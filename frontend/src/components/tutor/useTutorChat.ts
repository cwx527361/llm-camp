import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { apiDelete, apiGet, streamSse } from '../../api'
import type {
  ChatMessage,
  Citation,
  TutorSessionDetail,
  TutorSessionSummary,
  ToolCall,
} from '../../types'
import { mergeToolCallSnapshot } from './toolCalls'

export interface TutorChatController {
  sessions: TutorSessionSummary[]
  sessionId: string | null
  messages: ChatMessage[]
  input: string
  setInput: (value: string) => void
  unitId: string
  setUnitId: (value: string) => void
  streaming: boolean
  loadingSession: boolean
  error: string | null
  newChat: () => void
  stop: () => void
  openSession: (id: string) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  send: (textOverride?: string) => Promise<void>
}

/**
 * Shared state for the AI tutor chat surface. The tutor workspace keeps the
 * conversation list in its own sidebar, so the chat state lives above both the
 * sidebar and the conversation pane.
 */
export function useTutorChat(): TutorChatController {
  const queryClient = useQueryClient()
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [unitId, setUnitId] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [loadingSession, setLoadingSession] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const sessionsQuery = useQuery<{ items: TutorSessionSummary[]; total: number }>({
    queryKey: ['tutor-sessions'],
    queryFn: () => apiGet('/api/tutor/sessions?mode=chat'),
  })
  const sessions = sessionsQuery.data?.items ?? []

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  function updateLastAssistant(updater: (message: ChatMessage) => ChatMessage) {
    setMessages((previous) => {
      const next = [...previous]
      for (let index = next.length - 1; index >= 0; index -= 1) {
        if (next[index].role === 'assistant') {
          next[index] = updater(next[index])
          break
        }
      }
      return next
    })
  }

  function newChat() {
    abortRef.current?.abort()
    setSessionId(null)
    setMessages([])
    setInput('')
    setError(null)
    setUnitId('')
  }

  async function openSession(id: string) {
    if (streaming) return
    setLoadingSession(true)
    setError(null)
    try {
      const detail = await apiGet<TutorSessionDetail>(
        `/api/tutor/sessions/${encodeURIComponent(id)}`,
      )
      setSessionId(detail.id)
      setUnitId(detail.unit_id ?? '')
      setMessages(
        detail.messages
          .filter((message) => message.role === 'user' || message.role === 'assistant')
          .map((message) => ({
            id: message.id,
            role: message.role as 'user' | 'assistant',
            content: message.content,
            citations: message.citations,
            reasoning: message.reasoning ?? '',
            toolCalls: message.tool_calls ?? [],
          })),
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '加载会话失败')
    } finally {
      setLoadingSession(false)
    }
  }

  async function deleteSession(id: string) {
    try {
      await apiDelete(`/api/tutor/sessions/${encodeURIComponent(id)}`)
      if (id === sessionId) {
        setSessionId(null)
        setMessages([])
      }
      void queryClient.invalidateQueries({ queryKey: ['tutor-sessions'] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '删除会话失败')
    }
  }

  async function send(textOverride?: string) {
    const text = (textOverride ?? input).trim()
    if (!text || streaming) return
    setInput('')
    setError(null)
    setMessages((previous) => [
      ...previous,
      { role: 'user', content: text },
      {
        role: 'assistant',
        content: '',
        citations: [],
        reasoning: '',
        toolCalls: [],
        pending: true,
      },
    ])
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller
    const payload: Record<string, string> = { message: text }
    if (sessionId) payload.session_id = sessionId
    if (unitId) payload.unit_id = unitId

    try {
      await streamSse(
        '/api/tutor/chat',
        payload,
        ({ event, data }) => {
          if (event === 'session') {
            const info = data as { session_id: string }
            setSessionId(info.session_id)
            void queryClient.invalidateQueries({ queryKey: ['tutor-sessions'] })
          } else if (event === 'citations') {
            const info = data as { citations: Citation[] }
            updateLastAssistant((message) => ({ ...message, citations: info.citations }))
          } else if (event === 'reasoning') {
            const info = data as { text: string }
            updateLastAssistant((message) => ({
              ...message,
              reasoning: (message.reasoning ?? '') + info.text,
            }))
          } else if (event === 'tool_call') {
            const info = data as {
              index?: number
              id?: string
              name?: string
              arguments?: string
            }
            updateLastAssistant((message) => ({
              ...message,
              toolCalls: mergeToolCallSnapshot(message.toolCalls, info),
            }))
          } else if (event === 'delta') {
            const info = data as { text: string }
            updateLastAssistant((message) => ({
              ...message,
              content: message.content + info.text,
            }))
          } else if (event === 'done') {
            const info = data as {
              message_id: number
              content: string
              citations: Citation[]
              reasoning?: string
              tool_calls?: ToolCall[]
            }
            updateLastAssistant((message) => ({
              ...message,
              id: info.message_id,
              content: info.content || message.content,
              citations: info.citations ?? message.citations,
              reasoning: info.reasoning ?? message.reasoning,
              toolCalls: info.tool_calls ?? message.toolCalls,
              pending: false,
            }))
          } else if (event === 'error') {
            const info = data as { message: string }
            setError(info.message)
            updateLastAssistant((message) => ({ ...message, pending: false }))
          }
        },
        controller.signal,
      )
    } catch (caught) {
      const aborted =
        controller.signal.aborted ||
        (caught instanceof DOMException && caught.name === 'AbortError')
      if (aborted) {
        updateLastAssistant((message) => ({
          ...message,
          content: message.content || '已停止生成。',
          pending: false,
        }))
      } else {
        setError(caught instanceof Error ? caught.message : '请求失败，请稍后重试')
        updateLastAssistant((message) => ({ ...message, pending: false }))
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
      updateLastAssistant((message) => (message.pending ? { ...message, pending: false } : message))
      void queryClient.invalidateQueries({ queryKey: ['tutor-sessions'] })
    }
  }

  return {
    sessions,
    sessionId,
    messages,
    input,
    setInput,
    unitId,
    setUnitId,
    streaming,
    loadingSession,
    error,
    newChat,
    stop: () => abortRef.current?.abort(),
    openSession,
    deleteSession,
    send,
  }
}
