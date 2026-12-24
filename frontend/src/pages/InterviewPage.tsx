import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { apiGet, apiPost, formatDate } from '../api'
import { Icon } from '../components/Icon'
import type {
  InterviewHistoryResponse,
  InterviewMeta,
  InterviewMode,
  InterviewSessionState,
} from '../types'

const MODE_TONES: Record<string, { tile: string; accent: string }> = {
  rapid: {
    tile: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    accent: 'text-amber-600 dark:text-amber-400',
  },
  oral: {
    tile: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    accent: 'text-sky-600 dark:text-sky-400',
  },
  project: {
    tile: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
    accent: 'text-violet-600 dark:text-violet-400',
  },
  system: {
    tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    accent: 'text-emerald-600 dark:text-emerald-400',
  },
  full: {
    tile: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    accent: 'text-rose-600 dark:text-rose-400',
  },
}

const STATUS_LABEL: Record<string, string> = {
  completed: '已完成',
  in_progress: '进行中',
  abandoned: '已放弃',
}

const STATUS_STYLE: Record<string, string> = {
  completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  in_progress: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  abandoned: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="text-xs text-slate-400">— 分</span>
  }
  const tone =
    score >= 80
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
      : score >= 60
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
  return (
    <span className={`rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums ${tone}`}>
      {Math.round(score)} 分
    </span>
  )
}

function ModeCard({
  mode,
  pending,
  onStart,
}: {
  mode: InterviewMode
  pending: boolean
  onStart: (modeId: string) => void
}) {
  const tone = MODE_TONES[mode.id] ?? MODE_TONES.rapid
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800">
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone.tile}`}>
          <Icon name={mode.icon} size={22} />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5 text-[10px] text-slate-500">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
            {mode.item_count} 题
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
            约 {mode.duration_minutes} 分钟
          </span>
        </div>
      </div>
      <h3 className="mt-3 text-base font-semibold">{mode.name}</h3>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        {mode.description}
      </p>
      <p className={`mt-2 text-[11px] ${tone.accent}`}>{mode.outcome}</p>
      <button
        type="button"
        disabled={pending}
        onClick={() => onStart(mode.id)}
        className="mt-4 inline-flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-200"
      >
        <span>{pending ? '正在准备题目…' : '开始模拟'}</span>
        <span aria-hidden="true">→</span>
      </button>
    </article>
  )
}

export function InterviewPage() {
  const navigate = useNavigate()
  const metaQuery = useQuery<InterviewMeta>({
    queryKey: ['interview-meta'],
    queryFn: () => apiGet('/api/interviews/meta'),
  })
  const historyQuery = useQuery<InterviewHistoryResponse>({
    queryKey: ['interviews'],
    queryFn: () => apiGet('/api/interviews'),
  })
  const startMutation = useMutation({
    mutationFn: (mode: string) =>
      apiPost<InterviewSessionState>('/api/interviews', { mode }),
    onSuccess: (session) => {
      navigate(`/interview/${session.id}`)
    },
  })

  const history = historyQuery.data?.items ?? []
  const completed = history.filter((item) => item.status === 'completed')
  const scores = completed
    .map((item) => item.total_score)
    .filter((score): score is number => score !== null)
  const bestScore = scores.length > 0 ? Math.round(Math.max(...scores)) : null
  const averageScore =
    scores.length > 0
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : null
  const inProgress = history.filter((item) => item.status === 'in_progress')

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-amber-50 via-white to-sky-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl dark:bg-amber-700/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-amber-800 backdrop-blur dark:border-amber-900 dark:bg-slate-900/60 dark:text-amber-200">
              <Icon name="trophy" size={14} />
              INTERVIEW MODE · 用输出检验掌握度
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">模拟面试</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              不靠背诵八股，用限时作答暴露真实理解：客观题自动判分，口述题与项目深挖对照参考要点自评，
              系统设计按 rubric 复盘，最后得到分维度得分、弱项标签与推荐复习单元。
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="check-circle" size={13} className="text-emerald-500" />
                无 AI 也可完整使用
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="terminal" size={13} className="text-violet-500" />
                项目深挖含多层追问链
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="book" size={13} className="text-sky-500" />
                报告可导出 Markdown
              </span>
            </div>
          </div>

          <div className="flex gap-2.5">
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-center backdrop-blur dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-2xl font-extrabold tabular-nums">{completed.length}</div>
              <div className="text-[11px] text-slate-500">已完成</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-center backdrop-blur dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-2xl font-extrabold tabular-nums">{bestScore ?? '—'}</div>
              <div className="text-[11px] text-slate-500">最高分</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-center backdrop-blur dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-2xl font-extrabold tabular-nums">{averageScore ?? '—'}</div>
              <div className="text-[11px] text-slate-500">平均分</div>
            </div>
          </div>
        </div>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 via-white to-sky-50 p-5 dark:border-violet-900 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <Icon name="bot" size={23} />
          </span>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
              AI INTERVIEWER · 简历 × 公司 × JD
            </div>
            <h2 className="mt-1 text-base font-bold">上传简历，让 AI 考官按你的目标岗位出题</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              简历诊断与改写建议 · 联网搜索公司/岗位面经线索 · 大模型即时评分、追问与复盘报告。
              支持 PDF / DOCX / TXT / Markdown 或直接粘贴文本。
            </p>
          </div>
        </div>
        <Link
          to="/interview/ai"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
        >
          上传简历 · 定制 AI 面试
          <span aria-hidden="true">→</span>
        </Link>
      </section>

      {startMutation.error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          无法开始面试：{startMutation.error instanceof Error ? startMutation.error.message : '未知错误'}
        </div>
      )}

      {metaQuery.isLoading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          正在加载面试模式…
        </div>
      )}

      {metaQuery.error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          加载面试模式失败：{metaQuery.error instanceof Error ? metaQuery.error.message : '未知错误'}
        </div>
      )}

      {metaQuery.data && (
        <section className="space-y-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
              CHOOSE A MODE
            </div>
            <h2 className="mt-1 text-xl font-bold">选择面试模式</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {metaQuery.data.modes.map((mode) => (
              <ModeCard
                key={mode.id}
                mode={mode}
                pending={startMutation.isPending && startMutation.variables === mode.id}
                onStart={(modeId) => startMutation.mutate(modeId)}
              />
            ))}
          </div>
          <p className="text-xs text-slate-400">
            每道题独立计时；超时会按 0 分计入，客观题自动判分，主观题以你的诚实自评 + 参考要点为准。
          </p>
        </section>
      )}

      {inProgress.length > 0 && (
        <section className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">继续未完成的面试</h2>
            <span className="text-xs text-slate-500">{inProgress.length} 场</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {inProgress.map((item) => (
              <Link
                key={item.id}
                to={`/interview/${item.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:border-sky-400 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
              >
                <Icon name="play" size={13} />
                {item.mode_name} · {item.answered_count}/{item.total_items} 题
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              HISTORY
            </div>
            <h2 className="mt-1 text-xl font-bold">面试记录</h2>
          </div>
          <span className="text-xs text-slate-500">共 {history.length} 场</span>
        </div>

        {historyQuery.isLoading ? (
          <div className="mt-5 text-sm text-slate-500">正在加载面试记录…</div>
        ) : history.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
            <Icon name="compass" size={24} className="mx-auto mb-2 text-slate-400" />
            还没有面试记录，从上方选择一种模式开始第一场模拟。
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {history.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{item.mode_name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[item.status] ?? ''}`}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {formatDate(item.created_at)} · {item.answered_count}/{item.total_items} 题
                    {item.completed_at ? ` · 完成于 ${formatDate(item.completed_at)}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <ScoreBadge score={item.total_score} />
                  {item.status === 'completed' ? (
                    <Link
                      to={`/interview/${item.id}/report`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:hover:text-sky-300"
                    >
                      查看报告 →
                    </Link>
                  ) : item.status === 'in_progress' ? (
                    <Link
                      to={`/interview/${item.id}`}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
                    >
                      继续作答 →
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-400">已放弃</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
