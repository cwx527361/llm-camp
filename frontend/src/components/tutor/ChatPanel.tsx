import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiDelete, apiGet, formatDate, streamSse } from '../../api'
import type {
  ChatMessage,
  Citation,
  TutorSessionDetail,
  TutorSessionSummary,
  UnitSummary,
} from '../../types'
import { Markdown } from '../Markdown'

const QUICK_PROMPTS = [
  '为什么 softmax 要减最大值？',
  'RMSNorm 相比 LayerNorm 省了什么？',
  'GQA 的 KV 头数减少为什么能省显存？',
]

export function ChatPanel({ units }: { units: UnitSummary[] }) {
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
      { role: 'assistant', content: '', citations: [], pending: true },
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
          } else if (event === 'delta') {
            const info = data as { text: string }
            updateLastAssistant((message) => ({
              ...message,
              content: message.content + info.text,
            }))
          } else if (event === 'done') {
            const info = data as { message_id: number; content: string; citations: Citation[] }
            updateLastAssistant((message) => ({
              ...message,
              id: info.message_id,
              content: info.content || message.content,
              citations: info.citations ?? message.citations,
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

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={newChat}
          className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
        >
          ＋ 新会话
        </button>
        <div className="mt-3 space-y-1">
          {sessions.length === 0 ? (
            <p className="px-1 py-2 text-xs text-slate-500">还没有会话。问一个问题就会自动保存。</p>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className={`group flex items-start gap-1 rounded-lg px-2 py-1.5 text-xs ${
                  session.id === sessionId
                    ? 'bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void openSession(session.id)}
                  className="min-w-0 flex-1 text-left"
                  title={session.title}
                >
                  <div className="truncate font-medium">{session.title}</div>
                  <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
                    <span>{session.message_count} 条</span>
                    <span>{formatDate(session.updated_at)}</span>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`删除会话 ${session.title}`}
                  onClick={() => void deleteSession(session.id)}
                  className="shrink-0 px-1 text-slate-400 opacity-70 hover:text-red-600 hover:opacity-100"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      <section className="flex min-h-[560px] flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div className="text-sm font-medium">答疑 · 基于本地内容库</div>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            关联单元
            <select
              aria-label="关联单元"
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">检索全部内容</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loadingSession && <div className="text-sm text-slate-500">正在加载会话…</div>}
          {!loadingSession && messages.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500 dark:border-slate-700">
              <div className="font-medium text-slate-700 dark:text-slate-200">
                向 AI 助教提问，只会依据本地课程内容回答
              </div>
              <p className="mt-1">
                回答会附带可点击引用；内容库里找不到依据时会明确说明，不会编造来源。
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void send(prompt)}
                    className="rounded-full border border-slate-300 px-2.5 py-1 text-xs hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:hover:text-sky-300"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, index) =>
            message.role === 'user' ? (
              <div key={message.id ?? index} className="flex justify-end">
                <div className="max-w-[88%] whitespace-pre-wrap rounded-xl bg-sky-600 px-3 py-2 text-sm text-white">
                  {message.content}
                </div>
              </div>
            ) : (
              <div
                key={message.id ?? `assistant-${index}`}
                className="max-w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                {message.content ? (
                  <Markdown>{message.content}</Markdown>
                ) : message.pending ? (
                  <span className="text-slate-500">正在检索本地内容并生成回答…</span>
                ) : null}
                {message.pending && message.content && (
                  <span className="ml-0.5 inline-block animate-pulse text-sky-500">▍</span>
                )}
                {message.citations && message.citations.length > 0 && (
                  <div className="mt-3 border-t border-slate-200 pt-2 dark:border-slate-800">
                    <div className="text-xs font-medium text-slate-500">引用来源</div>
                    <ul className="mt-1.5 space-y-1">
                      {message.citations.map((citation, citationIndex) => {
                        const target = `${citation.url}${
                          citation.anchor ? `#${encodeURIComponent(citation.anchor)}` : ''
                        }`
                        return (
                          <li key={`${citation.source_id}-${citationIndex}`} className="text-xs">
                            {citation.url.startsWith('/') ? (
                              <Link to={target} className="text-sky-600 underline hover:text-sky-500">
                                [{citationIndex + 1}] {citation.title}
                              </Link>
                            ) : (
                              <a
                                href={citation.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-600 underline"
                              >
                                [{citationIndex + 1}] {citation.title}
                              </a>
                            )}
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
          <div className="mx-4 mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </div>
        )}

        <form
          className="border-t border-slate-100 p-3 dark:border-slate-800"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              aria-label="提问内容"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault()
                  void send()
                }
              }}
              rows={2}
              placeholder="提问（⌘/Ctrl + Enter 发送）…"
              className="min-h-16 flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            />
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                停止生成
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40"
              >
                发送
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}
