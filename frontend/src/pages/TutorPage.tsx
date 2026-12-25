import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { ChatPanel } from '../components/tutor/ChatPanel'
import { DraftsPanel } from '../components/tutor/DraftsPanel'
import { GeneratePanel } from '../components/tutor/GeneratePanel'
import { GradeOralPanel } from '../components/tutor/GradeOralPanel'
import { StudyPlanPanel } from '../components/tutor/StudyPlanPanel'
import { TutorStatusBar } from '../components/tutor/TutorStatusBar'
import { useTutorChat } from '../components/tutor/useTutorChat'
import type { RoadmapResponse, TutorStatus, UnitSummary } from '../types'
import { TRACK_ORDER } from '../types'

type TutorMode = 'chat' | 'generate' | 'grade' | 'plan' | 'drafts'

const TABS: { id: TutorMode; label: string; hint: string; icon: string; crumb: string }[] = [
  { id: 'chat', label: '答疑', hint: '带本地引用的流式问答', icon: 'chat', crumb: '本地答疑' },
  { id: 'generate', label: '出题', hint: '生成变式题草稿', icon: 'sparkles', crumb: '变式题生成' },
  { id: 'grade', label: '口述批改', hint: 'rubric 分维度评分', icon: 'checkbox', crumb: 'rubric 批改' },
  { id: 'plan', label: '学习建议', hint: '20 分钟今日计划', icon: 'target', crumb: '今日学习计划' },
  { id: 'drafts', label: '草稿箱', hint: '审核 / 采纳 / 丢弃', icon: 'project', crumb: '题目草稿审核' },
]

export function TutorPage() {
  const [mode, setMode] = useState<TutorMode>('chat')
  const { data: roadmap } = useQuery<RoadmapResponse>({
    queryKey: ['roadmap'],
    queryFn: () => apiGet('/api/roadmap'),
  })
  const statusQuery = useQuery<TutorStatus>({
    queryKey: ['tutor-status'],
    queryFn: () => apiGet('/api/tutor/status'),
    retry: false,
    refetchInterval: 30_000,
  })

  const units: UnitSummary[] = roadmap
    ? [...roadmap.tracks.flatMap((track) => track.units)].sort(
        (a, b) =>
          (TRACK_ORDER[a.track] ?? 9) - (TRACK_ORDER[b.track] ?? 9) ||
          a.stage - b.stage ||
          a.order - b.order,
      )
    : []

  const chat = useTutorChat()
  const currentTab = TABS.find((tab) => tab.id === mode) ?? TABS[0]
  const status = statusQuery.data
  const online = status?.connected === true

  function openSession(id: string) {
    if (chat.streaming) return
    setMode('chat')
    void chat.openSession(id)
  }

  function startNewChat() {
    setMode('chat')
    chat.newChat()
  }

  return (
    <div className="tutor-app">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">AI 助教</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            使用本地 LM Studio（OpenAI 兼容端点）答疑、出题、批改与规划；不可用时不影响学习/复习/测验。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <span className={`tutor-dot${online ? ' is-online' : ''}`} />
            {statusQuery.isLoading ? '检测中' : online ? '在线' : '离线'}
            {online && (
              <span className="max-w-[200px] truncate text-slate-400 dark:text-slate-500">
                · {status?.selected_model ?? status?.model}
              </span>
            )}
          </span>
          <button
            type="button"
            className="tutor-icon-btn is-bordered"
            onClick={() => void statusQuery.refetch()}
            disabled={statusQuery.isFetching}
            aria-label="重新检测助教连接"
            title="重新检测连接"
          >
            <Icon
              name="refresh"
              size={15}
              className={statusQuery.isFetching ? 'tutor-spin' : undefined}
            />
          </button>
        </div>
      </header>

      <div className="tutor-workspace">
        <aside className="tutor-side" aria-label="AI 助教工作台">
          <div className="tutor-side-head">
            <span className="tutor-side-title">工作台</span>
          </div>
          <nav className="tutor-mode-nav" aria-label="助教模式">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={mode === tab.id}
                onClick={() => setMode(tab.id)}
                title={tab.hint}
                className="tutor-mode-btn"
              >
                <Icon name={tab.icon} size={15} />
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>

          <div className="tutor-side-rule" />

          <div className="tutor-side-head">
            <span className="tutor-side-title">最近会话</span>
            <button
              type="button"
              onClick={startNewChat}
              aria-label="新会话"
              title="新会话"
              className="tutor-icon-btn"
            >
              <Icon name="plus" size={15} />
            </button>
          </div>
          <div className="tutor-session-list">
            {chat.sessions.length === 0 ? (
              <p className="tutor-session-empty">还没有会话。问一个问题就会自动保存。</p>
            ) : (
              chat.sessions.map((session) => {
                const active = mode === 'chat' && session.id === chat.sessionId
                return (
                  <div
                    key={session.id}
                    className={`tutor-session${active ? ' is-active' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => openSession(session.id)}
                      className="tutor-session-main"
                      title={session.title}
                      aria-current={active ? 'true' : undefined}
                    >
                      <span className="tutor-session-avatar">
                        <Icon name="chat" size={14} />
                      </span>
                      <span className="tutor-session-text">
                        <span className="tutor-session-title">{session.title}</span>
                        <span className="tutor-session-meta">
                          <span>{session.message_count} 条</span>
                          <span>{formatDate(session.updated_at)}</span>
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`删除会话 ${session.title}`}
                      onClick={() => void chat.deleteSession(session.id)}
                      className="tutor-session-delete"
                      title="删除会话"
                    >
                      <Icon name="x" size={13} />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        <section
          className={`tutor-main ${mode === 'chat' ? 'is-chat' : 'is-panel'}`}
          aria-label="AI 助教内容区"
        >
          {mode === 'chat' && <ChatPanel chat={chat} units={units} />}
          {mode === 'generate' && (
            <div className="tutor-main-scroll">
              <div className="tutor-panel-stack">
                <GeneratePanel units={units} onOpenDrafts={() => setMode('drafts')} />
              </div>
            </div>
          )}
          {mode === 'grade' && (
            <div className="tutor-main-scroll">
              <div className="tutor-panel-stack">
                <GradeOralPanel />
              </div>
            </div>
          )}
          {mode === 'plan' && (
            <div className="tutor-main-scroll">
              <div className="tutor-panel-stack">
                <StudyPlanPanel />
              </div>
            </div>
          )}
          {mode === 'drafts' && (
            <div className="tutor-main-scroll">
              <div className="tutor-panel-stack">
                <DraftsPanel />
              </div>
            </div>
          )}
        </section>

        <aside className="tutor-props" aria-label="助教状态与说明">
          <TutorStatusBar />
          <section className="tutor-props-section">
            <h2 className="tutor-props-heading">当前模块</h2>
            <dl className="tutor-props-list">
              <div className="tutor-props-row">
                <dt>模式</dt>
                <dd>{currentTab.crumb}</dd>
              </div>
              <div className="tutor-props-row">
                <dt>用途</dt>
                <dd>{currentTab.hint}</dd>
              </div>
            </dl>
          </section>
          <section className="tutor-props-section">
            <h2 className="tutor-props-heading">回答原则</h2>
            <p className="tutor-props-note">
              回答只依据本地课程、题目与前沿条目，并附带可点击引用；找不到依据时会明确说明，不会编造来源。AI
              生成内容仅供参考，请核对原文。
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
