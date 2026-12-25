import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import type { UnitSummary } from '../../types'
import { Icon } from '../Icon'
import { Markdown } from '../Markdown'
import { AssistantTrace } from './AssistantTrace'
import type { TutorChatController } from './useTutorChat'

const QUICK_PROMPTS = [
  '为什么 softmax 要减最大值？',
  'RMSNorm 相比 LayerNorm 省了什么？',
  'GQA 的 KV 头数减少为什么能省显存？',
]

export function ChatPanel({
  chat,
  units,
}: {
  chat: TutorChatController
  units: UnitSummary[]
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const { messages, streaming, loadingSession, error, sessionId } = chat
  const isEmpty = !loadingSession && messages.length === 0

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, loadingSession])

  return (
    <div className="tutor-chat">
      <header className="tutor-conv-head">
        <div className="tutor-conv-heading">
          <span className="tutor-conv-title">{sessionId ? '答疑会话' : '新对话'}</span>
          <span className="tutor-conv-sub">基于本地内容库 · 回答附引用</span>
        </div>
        <span className="tutor-pill">
          <span className="tutor-pill-dot" />
          本地 RAG
        </span>
      </header>

      <div
        ref={scrollRef}
        className={`tutor-msg-scroll${isEmpty ? ' is-empty' : ''}`}
        role="log"
        aria-label="对话消息"
        aria-live="polite"
      >
        {loadingSession && (
          <div className="tutor-chat-stream">
            <div className="tutor-loading-line">
              <span className="tutor-typing" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              正在加载会话…
            </div>
          </div>
        )}

        {isEmpty && (
          <div className="tutor-empty">
            <div className="tutor-agent-avatar">
              <Icon name="sparkles" size={22} />
            </div>
            <h2 className="tutor-empty-title">向 AI 助教提问</h2>
            <p className="tutor-empty-desc">
              只会依据本地课程内容回答，并附带可点击引用；内容库里找不到依据时会明确说明，不会编造来源。
            </p>
            <div className="tutor-starters" aria-label="推荐问题">
              {QUICK_PROMPTS.map((prompt, index) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void chat.send(prompt)}
                  className="tutor-starter"
                >
                  <span className="tutor-starter-index">0{index + 1}</span>
                  <span className="tutor-starter-text">{prompt}</span>
                  <Icon name="arrow-up" size={15} className="tutor-starter-arrow" />
                </button>
              ))}
            </div>
            <p className="tutor-empty-note">回答来自本地课程、题目与前沿条目，可回到原文核对。</p>
          </div>
        )}

        {!isEmpty && !loadingSession && (
          <div className="tutor-chat-stream">
            {messages.map((message, index) =>
              message.role === 'user' ? (
                <div key={message.id ?? index} className="tutor-msg-user">
                  <div className="tutor-bubble-user">{message.content}</div>
                </div>
              ) : (
                <div
                  key={message.id ?? `assistant-${index}`}
                  className="tutor-msg-assistant"
                >
                  <div className="tutor-agent-avatar tutor-agent-avatar-sm tutor-msg-avatar">
                    <Icon name="sparkles" size={14} />
                  </div>
                  <div className="tutor-msg-body">
                    <AssistantTrace
                      reasoning={message.reasoning}
                      toolCalls={message.toolCalls}
                      pending={Boolean(message.pending)}
                    />
                    {message.content ? (
                      <div className="tutor-assistant-text">
                        <Markdown className="tutor-markdown">{message.content}</Markdown>
                      </div>
                    ) : message.pending &&
                      !message.reasoning?.trim() &&
                      !(message.toolCalls && message.toolCalls.length > 0) ? (
                      <div className="tutor-msg-pending">
                        <span className="tutor-typing" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                        正在检索本地内容并生成回答…
                      </div>
                    ) : null}
                    {message.pending && message.content && (
                      <span className="tutor-cursor" aria-hidden="true" />
                    )}

                    {message.citations && message.citations.length > 0 && (
                      <div className="tutor-citations">
                        <div className="tutor-citations-label">引用来源</div>
                        <div className="tutor-citation-list">
                          {message.citations.map((citation, citationIndex) => {
                            const target = `${citation.url}${
                              citation.anchor ? `#${encodeURIComponent(citation.anchor)}` : ''
                            }`
                            const label = `[${citationIndex + 1}] ${citation.title}`
                            return citation.url.startsWith('/') ? (
                              <Link key={`${citation.source_id}-${citationIndex}`} to={target} className="tutor-citation">
                                {label}
                              </Link>
                            ) : (
                              <a
                                key={`${citation.source_id}-${citationIndex}`}
                                href={citation.url}
                                target="_blank"
                                rel="noreferrer"
                                className="tutor-citation"
                              >
                                {label}
                              </a>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {message.content && !message.pending && (
                      <div className="tutor-msg-meta">AI 助教 · 基于本地内容库</div>
                    )}
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="tutor-inline-error" role="alert">
          {error}
        </div>
      )}

      <div className="tutor-composer-wrap">
        <form
          className="tutor-composer"
          onSubmit={(event) => {
            event.preventDefault()
            void chat.send()
          }}
        >
          <textarea
            aria-label="提问内容"
            value={chat.input}
            onChange={(event) => chat.setInput(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                void chat.send()
              }
            }}
            rows={2}
            placeholder="向 AI 助教提问…"
            className="tutor-composer-input"
          />
          <div className="tutor-composer-bar">
            <label className="tutor-unit-select">
              <Icon name="database" size={14} />
              <span className="tutor-unit-select-label">关联单元</span>
              <select
                aria-label="关联单元"
                value={chat.unitId}
                onChange={(event) => chat.setUnitId(event.target.value)}
              >
                <option value="">全部内容</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.title}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={13} />
            </label>
            <div className="tutor-composer-actions">
              {streaming ? (
                <button
                  type="button"
                  onClick={chat.stop}
                  className="tutor-stop-btn"
                >
                  <span className="tutor-stop-square" aria-hidden="true" />
                  停止生成
                </button>
              ) : (
                <button
                  type="submit"
                  aria-label="发送"
                  title="发送"
                  disabled={!chat.input.trim()}
                  className="tutor-send-btn"
                >
                  <Icon name="arrow-up" size={16} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </form>
        <p className="tutor-composer-hint">
          AI 助教依据本地课程内容库回答，重要信息请核对原文
          <span aria-hidden="true"> · </span>
          ⌘/Ctrl + Enter 发送
        </p>
      </div>
    </div>
  )
}
