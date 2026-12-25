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

const MODE_TONES: Record<string, { tile: string; accent: string; soft: string }> = {
  rapid: {
    tile: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    accent: 'text-amber-600 dark:text-amber-400',
    soft: 'bg-amber-50 dark:bg-amber-950/20',
  },
  oral: {
    tile: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    accent: 'text-sky-600 dark:text-sky-400',
    soft: 'bg-sky-50 dark:bg-sky-950/20',
  },
  project: {
    tile: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
    accent: 'text-violet-600 dark:text-violet-400',
    soft: 'bg-violet-50 dark:bg-violet-950/20',
  },
  system: {
    tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    accent: 'text-emerald-600 dark:text-emerald-400',
    soft: 'bg-emerald-50 dark:bg-emerald-950/20',
  },
  full: {
    tile: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    accent: 'text-rose-600 dark:text-rose-400',
    soft: 'bg-rose-50 dark:bg-rose-950/20',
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

const INTERVIEW_TIPS = [
  { icon: 'chat', title: '先给结论', text: '先用一句话回答问题，再展开依据与例子，避免面试官等待太久。' },
  { icon: 'gauge', title: '用证据说话', text: '项目题尽量落到具体指标、取舍与失败样例，而不是只堆技术名词。' },
  { icon: 'alert', title: '说出边界', text: '主动讲清方案何时有效、何时失效，比“万能答案”更能体现深度。' },
]

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="shrink-0 text-xs text-slate-400">— 分</span>
  }
  const tone =
    score >= 80
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
      : score >= 60
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
  return (
    <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold tabular-nums ${tone}`}>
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
    <article className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800">
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.tile}`}>
          <Icon name={mode.icon} size={20} />
        </span>
        <div className="flex flex-wrap justify-end gap-1 text-[10px] text-slate-500">
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
            {mode.item_count} 题
          </span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
            {mode.duration_minutes} 分钟
          </span>
        </div>
      </div>
      <h3 className="mt-2.5 text-[15px] font-semibold">{mode.name}</h3>
      <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        {mode.description}
      </p>
      <p className={`mt-2 rounded-lg px-2 py-1.5 text-[11px] leading-snug ${tone.soft} ${tone.accent}`}>
        {mode.outcome}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => onStart(mode.id)}
        className="mt-3 inline-flex items-center justify-between rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium transition group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:group-hover:border-slate-100 dark:group-hover:bg-slate-100 dark:group-hover:text-slate-900"
      >
        <span>{pending ? '正在准备题目…' : '开始模拟'}</span>
        <span aria-hidden="true">→</span>
      </button>
    </article>
  )
}

function FeaturedModeCard({
  mode,
  pending,
  onStart,
}: {
  mode: InterviewMode
  pending: boolean
  onStart: (modeId: string) => void
}) {
  const tone = MODE_TONES[mode.id] ?? MODE_TONES.full
  return (
    <article className="relative overflow-hidden rounded-2xl border border-rose-200/80 bg-gradient-to-r from-rose-50 via-white to-amber-50 p-5 sm:p-6 dark:border-rose-900/70 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20">
      <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-rose-200/30 blur-3xl dark:bg-rose-800/15" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${tone.tile}`}>
            <Icon name={mode.icon} size={24} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="rounded-full bg-slate-900 px-2 py-0.5 font-medium text-white dark:bg-slate-100 dark:text-slate-900">
                {mode.id === 'full' ? '推荐 · 全流程' : '快速开始'}
              </span>
              <span className="rounded-full bg-white/70 px-2 py-0.5 text-slate-500 ring-1 ring-slate-200/80 dark:bg-slate-900/60 dark:text-slate-400 dark:ring-slate-800">
                {mode.item_count} 题 · 约 {mode.duration_minutes} 分钟
              </span>
            </div>
            <h3 className="mt-2 text-lg font-bold tracking-tight">{mode.name}</h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {mode.description}
            </p>
            <p className={`mt-1.5 text-[11px] font-medium ${tone.accent}`}>{mode.outcome}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => onStart(mode.id)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50 md:self-center dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-rose-200"
        >
          {pending ? '正在准备题目…' : '开始模拟'}
          <span aria-hidden="true">→</span>
        </button>
      </div>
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
  const modes = metaQuery.data?.modes ?? []
  const featuredMode = modes.find((mode) => mode.id === 'full') ?? modes[0]
  const regularModes = featuredMode
    ? modes.filter((mode) => mode.id !== featuredMode.id)
    : []

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      {/* Hero */}
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-amber-50 via-white to-sky-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl dark:bg-amber-700/10" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-52 w-52 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-800/10" />
        <div className="relative grid gap-7 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-amber-800 backdrop-blur dark:border-amber-900 dark:bg-slate-900/60 dark:text-amber-200">
              <Icon name="trophy" size={14} />
              INTERVIEW MODE · 用输出检验掌握度
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">模拟面试</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              不靠背诵八股，用限时作答暴露真实理解：客观题自动判分，口述、项目深挖与系统设计对照参考要点自评，
              最终得到分维度得分、弱项标签与推荐复习单元。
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

          <div className="rounded-2xl border border-white/80 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              <span>面试仪表</span>
              <Icon name="gauge" size={15} className="text-amber-500" />
            </div>
            <div className="mt-2 grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700">
              <div className="pr-2 text-center">
                <div className="text-2xl font-extrabold tabular-nums">{completed.length}</div>
                <div className="text-[11px] text-slate-500">已完成</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-2xl font-extrabold tabular-nums">{bestScore ?? '—'}</div>
                <div className="text-[11px] text-slate-500">最高分</div>
              </div>
              <div className="pl-2 text-center">
                <div className="text-2xl font-extrabold tabular-nums">{averageScore ?? '—'}</div>
                <div className="text-[11px] text-slate-500">平均分</div>
              </div>
            </div>
            <p className="mt-3 border-t border-slate-200/70 pt-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800">
              每次模拟都会保存模式、逐题得分与复盘记录；放弃的场次不计入完成趋势。
            </p>
          </div>
        </div>
      </header>

      {/* AI interviewer banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-600 p-5 text-white shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-fuchsia-300/20 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
              <Icon name="bot" size={25} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-100">
                AI INTERVIEWER
                <span className="rounded-full bg-white/15 px-2 py-0.5 font-medium normal-case tracking-normal text-white">
                  简历 × 公司 × JD
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-bold tracking-tight">
                上传简历，让 AI 考官按你的目标岗位出题
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-violet-100">
                简历诊断与改写建议 · 联网搜索面经线索 · 个性化出题 · 大模型逐题评分与追问 · 复盘报告。
                支持 PDF / DOCX / TXT / Markdown 或直接粘贴文本。
              </p>
            </div>
          </div>
          <Link
            to="/interview/ai"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-violet-700 shadow-sm transition hover:bg-violet-50"
          >
            上传简历 · 定制 AI 面试
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      {inProgress.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 dark:border-sky-900 dark:bg-sky-950/30">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="play" size={15} className="text-sky-600 dark:text-sky-400" />
            继续未完成的面试
            <span className="text-xs font-normal text-slate-500">（{inProgress.length} 场）</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {inProgress.slice(0, 4).map((item) => (
              <Link
                key={item.id}
                to={`/interview/${item.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-medium text-sky-700 transition hover:border-sky-400 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
              >
                <Icon name="chat" size={12} />
                {item.mode_name} · {item.answered_count}/{item.total_items} 题
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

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
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
          <div className="min-w-0 space-y-6">
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
                    CHOOSE A MODE
                  </div>
                  <h2 className="mt-1 text-xl font-bold">选择面试模式</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    每道题独立计时；客观题自动判分，主观题以你的诚实自评 + 参考要点为准。
                  </p>
                </div>
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                  {modes.length} 种模式可选
                </span>
              </div>

              {featuredMode && (
                <FeaturedModeCard
                  mode={featuredMode}
                  pending={startMutation.isPending && startMutation.variables === featuredMode.id}
                  onStart={(modeId) => startMutation.mutate(modeId)}
                />
              )}

              {regularModes.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {regularModes.map((mode) => (
                    <ModeCard
                      key={mode.id}
                      mode={mode}
                      pending={startMutation.isPending && startMutation.variables === mode.id}
                      onStart={(modeId) => startMutation.mutate(modeId)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Icon name="sparkles" size={16} className="text-amber-500" />
                三个让答案更像“面试回答”的习惯
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {INTERVIEW_TIPS.map((tip) => (
                  <div key={tip.title} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/50">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Icon name={tip.icon} size={14} className="text-slate-500" />
                      {tip.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{tip.text}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-5 xl:sticky xl:top-20 xl:self-start">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    HISTORY
                  </div>
                  <h2 className="mt-0.5 text-base font-bold">面试记录</h2>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {history.length} 场
                </span>
              </div>

              {historyQuery.isLoading ? (
                <div className="mt-4 text-xs text-slate-500">正在加载面试记录…</div>
              ) : historyQuery.error ? (
                <div className="mt-4 text-xs text-rose-600 dark:text-rose-400">面试记录加载失败</div>
              ) : history.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs leading-relaxed text-slate-500 dark:border-slate-700">
                  <Icon name="compass" size={20} className="mx-auto mb-1.5 text-slate-400" />
                  还没有面试记录，选择左侧任一模式开始第一场模拟。
                </div>
              ) : (
                <ul className="mt-3 max-h-[30rem] space-y-2 overflow-auto pr-0.5">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 dark:border-slate-800 dark:bg-slate-950/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold">{item.mode_name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[item.status] ?? ''}`}>
                              {STATUS_LABEL[item.status] ?? item.status}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            {formatDate(item.created_at)} · {item.answered_count}/{item.total_items} 题
                          </div>
                        </div>
                        <ScoreBadge score={item.total_score} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2 text-[11px] dark:border-slate-800">
                        <span className="text-slate-400">
                          {item.completed_at ? `完成于 ${formatDate(item.completed_at)}` : '尚未完成'}
                        </span>
                        {item.status === 'completed' ? (
                          <Link
                            to={`/interview/${item.id}/report`}
                            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            查看报告 →
                          </Link>
                        ) : item.status === 'in_progress' ? (
                          <Link
                            to={`/interview/${item.id}`}
                            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            继续作答 →
                          </Link>
                        ) : (
                          <span className="text-slate-400">已放弃</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Icon name="book" size={16} className="text-sky-500" />
                报告会告诉你什么
              </div>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-500">
                <li>· 综合得分与分维度表现</li>
                <li>· 弱项标签与推荐复习单元</li>
                <li>· 逐题参考要点、追问链与改进建议</li>
              </ul>
              <Link
                to="/roadmap"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                查看学习路线
                <span aria-hidden="true">→</span>
              </Link>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}
