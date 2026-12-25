import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link } from 'react-router-dom'
import { apiGet, streamSse } from '../../api'
import type {
  ChatMessage,
  Citation,
  TutorSessionDetail,
  TutorSessionSummary,
  ToolCall,
  TutorStatus,
  UnitDetail,
} from '../../types'
import { Markdown } from '../Markdown'
import { AssistantTrace } from '../tutor/AssistantTrace'
import { mergeToolCallSnapshot } from '../tutor/toolCalls'

export interface AICompanionPanelHandle {
  explain: (section?: string) => void
}

interface CompanionPayload {
  intent: 'explain' | 'chat'
  section?: string
  message?: string
}

const QUICK_PROMPTS = [
  '用更简单的直觉再讲一遍',
  '给我一个最小例子',
  '这里最容易理解错的地方是什么？',
  '出一道题检查我是否真的理解',
]

export const AICompanionPanel = forwardRef<AICompanionPanelHandle, { unit: UnitDetail }>(
  function AICompanionPanel({ unit }, ref) {
    const queryClient = useQueryClient()
    const panelRef = useRef<HTMLElement | null>(null)
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const abortRef = useRef<AbortController | null>(null)
    const restoredRef = useRef(false)

    const [section, setSection] = useState('')
    const [sessionId, setSessionId] = useState<string | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [streaming, setStreaming] = useState(false)
    const [loadingHistory, setLoadingHistory] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const sections = useMemo(
      () => [
        ...new Set(
          unit.content_md
            .split('\n')
            .filter((line) => line.startsWith('## '))
            .map((line) => line.slice(3).trim())
            .filter((heading) => heading && heading !== '来源'),
        ),
      ],
      [unit.content_md],
    )

    const statusQuery = useQuery<TutorStatus>({
      queryKey: ['tutor-status'],
      queryFn: () => apiGet('/api/tutor/status'),
      retry: false,
      refetchInterval: 30_000,
    })
    const status = statusQuery.data
    const disconnected = status?.connected === false

    const sessionsQuery = useQuery<{ items: TutorSessionSummary[]; total: number }>({
      queryKey: ['companion-sessions', unit.id],
      queryFn: () =>
        apiGet(
          `/api/tutor/sessions?mode=companion&unit_id=${encodeURIComponent(unit.id)}`,
        ),
      retry: false,
    })

    useEffect(() => {
      if (restoredRef.current || sessionsQuery.isLoading) return
      restoredRef.current = true
      const latest = sessionsQuery.data?.items?.[0]
      if (!latest) return
      let cancelled = false
      setLoadingHistory(true)
      apiGet<TutorSessionDetail>(
        `/api/tutor/sessions/${encodeURIComponent(latest.id)}`,
      )
        .then((detail) => {
          if (cancelled) return
          setSessionId(detail.id)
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
        })
        .catch(() => {
          // A missing history should never block a fresh companion conversation.
        })
        .finally(() => {
          if (!cancelled) setLoadingHistory(false)
        })
      return () => {
        cancelled = true
      }
    }, [sessionsQuery.isLoading, sessionsQuery.data])

    useEffect(() => {
      const container = scrollRef.current
      if (container) container.scrollTop = container.scrollHeight
    }, [messages])

    useEffect(
      () => () => {
        abortRef.current?.abort()
      },
      [],
    )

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

    function requireConnection(): boolean {
      if (!disconnected) return true
      setError('LM Studio 未连接，暂时无法生成讲解。你仍可阅读正文和做随堂测验。')
      return false
    }

    async function requestStream(payload: CompanionPayload, localUserText: string) {
      if (streaming || !requireConnection()) return
      setError(null)
      setMessages((previous) => [
        ...previous,
        { role: 'user', content: localUserText },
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
      const body: Record<string, unknown> = { unit_id: unit.id, ...payload }
      if (sessionId) body.session_id = sessionId

      try {
        await streamSse(
          '/api/tutor/companion/chat',
          body,
          ({ event, data }) => {
            if (event === 'session') {
              const info = data as { session_id: string }
              setSessionId(info.session_id)
              void queryClient.invalidateQueries({
                queryKey: ['companion-sessions', unit.id],
              })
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
          setError(caught instanceof Error ? caught.message : 'AI 陪学请求失败')
          updateLastAssistant((message) => ({ ...message, pending: false }))
        }
      } finally {
        setStreaming(false)
        abortRef.current = null
        updateLastAssistant((message) =>
          message.pending ? { ...message, pending: false } : message,
        )
        void queryClient.invalidateQueries({
          queryKey: ['companion-sessions', unit.id],
        })
      }
    }

    function sendExplain(sectionOverride?: string) {
      if (!requireConnection()) return
      const target = sectionOverride ?? section
      if (sectionOverride !== undefined) setSection(sectionOverride)
      panelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
      const payload: CompanionPayload = { intent: 'explain' }
      if (target) payload.section = target
      void requestStream(
        payload,
        target ? `请讲解「${target}」` : '请带我通览这一章',
      )
    }

    useImperativeHandle(ref, () => ({
      explain: (target?: string) => sendExplain(target),
    }))

    function sendQuestion(textOverride?: string) {
      const text = (textOverride ?? input).trim()
      if (!text || streaming || !requireConnection()) return
      setInput('')
      const payload: CompanionPayload = { intent: 'chat', message: text }
      if (section) payload.section = section
      void requestStream(payload, text)
    }

    function newConversation() {
      abortRef.current?.abort()
      setSessionId(null)
      setMessages([])
      setInput('')
      setError(null)
    }

    const statusLabel = statusQuery.isLoading
      ? '检查连接…'
      : disconnected
        ? 'LM Studio 未连接'
        : status?.connected
          ? `已连接 · ${status.selected_model ?? status.model}`
          : '连接状态未知'

    return (
      <section
        ref={panelRef}
        aria-label="AI 陪学"
        className="rounded-xl border border-sky-200 bg-white dark:border-sky-900 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">AI 陪学</span>
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  disconnected
                    ? 'bg-amber-500'
                    : status?.connected
                      ? 'bg-emerald-500'
                      : 'bg-slate-400'
                }`}
              />
              <span className="text-[11px] text-slate-500">{statusLabel}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              围绕本章内容讲解、追问、检查理解
            </p>
          </div>
          {(messages.length > 0 || sessionId) && (
            <button
              type="button"
              onClick={newConversation}
              className="shrink-0 rounded-lg border border-slate-300 px-2 py-1 text-[11px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              新对话
            </button>
          )}
        </div>

        <div className="px-4 pt-3">
          {disconnected ? (
            <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              LM Studio 未连接，AI 讲解暂时不可用。你仍可阅读正文、做随堂测验和复习。
              <Link to="/settings" className="ml-1 underline">
                去设置
              </Link>
            </div>
          ) : null}

          <div className="text-xs font-medium text-slate-500">讲解范围</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={section === ''}
              onClick={() => setSection('')}
              className={`rounded-full border px-2.5 py-1 text-xs transition ${
                section === ''
                  ? 'border-sky-500 bg-sky-600 text-white'
                  : 'border-slate-300 hover:border-sky-400 dark:border-slate-700'
              }`}
            >
              整章
            </button>
            {sections.map((heading) => (
              <button
                key={heading}
                type="button"
                aria-pressed={section === heading}
                onClick={() => setSection(heading)}
                className={`rounded-full border px-2.5 py-1 text-xs transition ${
                  section === heading
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-300 hover:border-sky-400 dark:border-slate-700'
                }`}
              >
                {heading}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={streaming || disconnected}
            onClick={() => sendExplain()}
            className="mt-3 w-full rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {streaming ? 'AI 生成中…' : section ? `AI 讲解「${section}」` : 'AI 讲解整章'}
          </button>
        </div>

        <div
          ref={scrollRef}
          className="mt-3 max-h-[430px] min-h-[180px] space-y-3 overflow-y-auto px-4 py-1"
        >
          {loadingHistory && (
            <div className="text-xs text-slate-500">正在恢复上次陪学记录…</div>
          )}
          {!loadingHistory && messages.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 p-3 text-xs leading-relaxed text-slate-500 dark:border-slate-700">
              点击上方按钮，让 AI 老师按「直觉 → 推导/代码 → 实验 → 易错点 → 检查问题」
              带你学这一章；也可以选中某个章节单独讲解，或直接在下方追问。
            </div>
          )}

          {messages.map((message, index) =>
            message.role === 'user' ? (
              <div key={message.id ?? index} className="flex justify-end">
                <div className="max-w-[90%] whitespace-pre-wrap rounded-xl bg-sky-600 px-3 py-2 text-sm text-white">
                  {message.content}
                </div>
              </div>
            ) : (
              <div
                key={message.id !== undefined ? `${message.id}-${index}` : `assistant-${index}`}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                <AssistantTrace
                  reasoning={message.reasoning}
                  toolCalls={message.toolCalls}
                  pending={Boolean(message.pending)}
                />
                {message.content ? (
                  <Markdown>{message.content}</Markdown>
                ) : message.pending &&
                  !message.reasoning?.trim() &&
                  !(message.toolCalls && message.toolCalls.length > 0) ? (
                  <span className="text-xs text-slate-500">
                    AI 正在结合本章内容组织讲解…
                  </span>
                ) : null}
                {message.pending && message.content && (
                  <span className="ml-0.5 inline-block animate-pulse text-sky-500">▍</span>
                )}
                {message.citations && message.citations.length > 0 && (
                  <div className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                    <div className="text-[11px] font-medium text-slate-500">本章引用</div>
                    <ul className="mt-1 space-y-1">
                      {message.citations.map((citation, citationIndex) => {
                        const target = `${citation.url}${
                          citation.anchor ? `#${encodeURIComponent(citation.anchor)}` : ''
                        }`
                        return (
                          <li key={`${citation.source_id}-${citationIndex}`} className="text-[11px]">
                            <a
                              href={target}
                              className="text-sky-600 underline hover:text-sky-500 dark:text-sky-400"
                            >
                              [{citationIndex + 1}] {citation.title}
                            </a>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ),
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </div>
        )}

        <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
          {messages.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={streaming || disconnected}
                  onClick={() => sendQuestion(prompt)}
                  className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-sky-400 hover:text-sky-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              sendQuestion()
            }}
          >
            <textarea
              aria-label="向陪学 AI 提问"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault()
                  sendQuestion()
                }
              }}
              rows={2}
              placeholder="追问：这一步为什么？还有别的例子吗？"
              className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-2 flex justify-end gap-2">
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  停止生成
                </button>
              ) : (
                <button
                  type="submit"
                  aria-label="发送陪学问答"
                  disabled={!input.trim() || disconnected}
                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
                >
                  发送
                </button>
              )}
            </div>
          </form>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            AI 讲解基于本章本地内容与引用，重要结论请对照原文；LM Studio 不可用时不影响阅读与测验。
          </p>
        </div>
      </section>
    )
  },
)
