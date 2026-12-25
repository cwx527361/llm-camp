import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiGet, apiSend, formatPercent } from '../api'
import { Icon } from '../components/Icon'
import { RadarChart } from '../components/RadarChart'
import type { DashboardData, StudyTaskItem } from '../types'

const TRACK_TONES: Record<string, { bar: string; dot: string }> = {
  tool: { bar: 'bg-sky-500', dot: 'bg-sky-500' },
  principle: { bar: 'bg-violet-500', dot: 'bg-violet-500' },
  frontier: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
}

const FALLBACK_TRACK_TONES = [
  { bar: 'bg-sky-500', dot: 'bg-sky-500' },
  { bar: 'bg-violet-500', dot: 'bg-violet-500' },
  { bar: 'bg-amber-500', dot: 'bg-amber-500' },
]

const ACCURACY_TONES = {
  sky: {
    tile: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300',
    bar: 'bg-sky-500',
  },
  violet: {
    tile: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300',
    bar: 'bg-violet-500',
  },
  emerald: {
    tile: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300',
    bar: 'bg-emerald-500',
  },
} as const

function AccuracyCard({
  label,
  value,
  hint,
  percent,
  tone,
}: {
  label: string
  value: string
  hint: string
  percent: number
  tone: keyof typeof ACCURACY_TONES
}) {
  const colors = ACCURACY_TONES[tone]
  const width = Math.min(100, Math.max(0, percent))
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${colors.tile}`}>
          <Icon name="gauge" size={16} />
        </span>
      </div>
      <div className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full rounded-full ${colors.bar}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}

export function DashboardPage() {
  const queryClient = useQueryClient()
  const { data, isLoading, error } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => apiGet('/api/dashboard'),
  })
  const toggleTask = useMutation({
    mutationFn: (task: StudyTaskItem) =>
      apiSend(`/api/tutor/tasks/${task.id}`, 'PATCH', { done: !task.done }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-500">正在加载学习仪表盘…</div>
  }
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const { today, totals, accuracy, radar, weak_tags: weakTags, upcoming_due: upcomingDue } = data
  const maxUpcoming = Math.max(1, ...upcomingDue.map((day) => day.count))
  const summaryItems = [
    { label: '到期复习', value: String(today.due_reviews), icon: 'target' },
    { label: '累计作答', value: String(totals.attempts), icon: 'checkbox' },
    { label: '总正确率', value: formatPercent(accuracy.all.accuracy), icon: 'gauge' },
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6 lg:p-8">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-100/80 px-6 py-7 sm:px-8 lg:px-10 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl dark:bg-sky-700/20" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-300/30 blur-3xl dark:bg-violet-800/20" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-sky-800 backdrop-blur dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-200">
              <Icon name="dashboard" size={14} />
              TODAY&apos;S LEARNING DASHBOARD
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
              今日仪表盘
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              把到期复习、下一单元、口述练习和薄弱标签收在一个工作台里；数据只保存在这台电脑。
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50/90 px-3 py-1 font-medium text-amber-800 backdrop-blur dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
                <Icon name="flame" size={14} />
                连续学习 {data.streak_days} 天
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-3 py-1 text-slate-600 backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/60 dark:text-slate-300">
                <Icon name="spark" size={13} className="text-sky-600 dark:text-sky-400" />
                {data.date} · 本地学习数据
              </span>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 sm:gap-3">
            {summaryItems.map((item) => (
              <div
                key={item.label}
                className="min-w-[92px] rounded-2xl border border-white/70 bg-white/80 px-3 py-3 text-center shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/70"
              >
                <Icon
                  name={item.icon}
                  size={15}
                  className="mx-auto text-sky-600 dark:text-sky-400"
                />
                <div className="mt-1 text-xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                  {item.value}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {totals.attempts === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50 to-violet-50/60 px-4 py-3 text-sm text-sky-900 dark:border-sky-900/70 dark:from-sky-950/30 dark:to-violet-950/20 dark:text-sky-100">
          <span className="inline-flex items-start gap-2">
            <Icon name="sparkles" size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              还没有答题记录。建议今天先完成「{today.next_unit?.title ?? '第一个单元'}」，再做 3 道题。
            </span>
          </span>
          <Link
            to="/roadmap"
            className="rounded-lg border border-sky-200 bg-white/70 px-3 py-1 text-xs font-medium text-sky-700 transition hover:border-sky-400 hover:bg-white dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-300"
          >
            查看学习路线 →
          </Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-sm">
                <Icon name="target" size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  今天的 20 分钟
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  先清到期复习，再推进下一单元，最后用一道口述收尾。
                </p>
              </div>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
              3 步学习路径
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Link
              to="/review"
              className="group rounded-xl border border-sky-200/70 bg-sky-50/60 p-3.5 transition hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-50 hover:shadow-sm dark:border-sky-900/60 dark:bg-sky-950/20 dark:hover:border-sky-800 dark:hover:bg-sky-950/30"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-300">
                  <Icon name="target" size={14} />
                  ① 到期复习
                </span>
                <Icon
                  name="arrow-up"
                  size={13}
                  className="rotate-45 text-sky-400 opacity-0 transition group-hover:opacity-100"
                />
              </div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                {today.due_reviews}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {today.due_reviews > 0 ? '进入复习队列 →' : '当前没有到期卡片'}
              </div>
            </Link>

            {today.next_unit ? (
              <Link
                to={`/units/${today.next_unit.slug}`}
                className="group rounded-xl border border-violet-200/70 bg-violet-50/60 p-3.5 transition hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:shadow-sm dark:border-violet-900/60 dark:bg-violet-950/20 dark:hover:border-violet-800 dark:hover:bg-violet-950/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 dark:text-violet-300">
                    <Icon name="book" size={14} />
                    ② 下一单元
                  </span>
                  <Icon
                    name="arrow-up"
                    size={13}
                    className="rotate-45 text-violet-400 opacity-0 transition group-hover:opacity-100"
                  />
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">
                  {today.next_unit.title}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  约 {today.next_unit.est_minutes} 分钟
                </div>
              </Link>
            ) : (
              <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-3.5 text-sm text-slate-600 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="trophy" size={16} className="text-amber-500" />
                  全部单元已完成
                </span>
              </div>
            )}

            {today.oral_question ? (
              <Link
                to={`/units/${today.oral_question.unit_slug ?? ''}`}
                className="group rounded-xl border border-amber-200/70 bg-amber-50/60 p-3.5 transition hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50 hover:shadow-sm dark:border-amber-900/60 dark:bg-amber-950/20 dark:hover:border-amber-800 dark:hover:bg-amber-950/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <Icon name="chat" size={14} />
                    ③ 口述练习
                  </span>
                  <Icon
                    name="arrow-up"
                    size={13}
                    className="rotate-45 text-amber-400 opacity-0 transition group-hover:opacity-100"
                  />
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-slate-800 dark:text-slate-100">
                  {today.oral_question.stem_md}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  30–90 秒自述 + 要点自评
                </div>
              </Link>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-3.5 text-sm text-slate-500 dark:border-slate-700">
                暂无口述题
              </div>
            )}
          </div>

          {(today.tutor_tasks ?? []).length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Icon name="bot" size={14} className="text-sky-600 dark:text-sky-400" />
                AI 助教计划任务
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                  {today.tutor_tasks.length}
                </span>
              </div>
              <ul className="mt-2.5 space-y-2">
                {today.tutor_tasks.map((task) => (
                  <li key={task.id} className="flex items-start gap-2 text-sm">
                    <button
                      type="button"
                      aria-label={task.done ? `标记未完成 ${task.title}` : `完成任务 ${task.title}`}
                      disabled={toggleTask.isPending}
                      onClick={() => toggleTask.mutate(task)}
                      className="mt-0.5 inline-flex items-center leading-none"
                    >
                      <Icon
                        name={task.done ? 'checkbox-checked' : 'checkbox'}
                        size={18}
                        className={task.done ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}
                      />
                    </button>
                    <span className={task.done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'}>
                      {task.title}
                    </span>
                    <span className="ml-auto shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {task.minutes} 分钟
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Link
              to="/roadmap"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-800 dark:hover:text-sky-300"
            >
              学习路线
            </Link>
            <Link
              to="/mistakes"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-800 dark:hover:text-sky-300"
            >
              错题本（{totals.open_mistakes}）
            </Link>
            <Link
              to="/units"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-800 dark:hover:text-sky-300"
            >
              全部单元（{totals.units_completed}/{totals.units}）
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
              <Icon name="layers" size={18} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                三轨进度
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                理论、实践与工程三条路线的完成情况。
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {data.tracks.map((track, index) => {
              const tone =
                TRACK_TONES[track.track] ??
                FALLBACK_TRACK_TONES[index % FALLBACK_TRACK_TONES.length]
              return (
                <div key={track.track}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                      <span className={`inline-block h-2 w-2 rounded-full ${tone.dot}`} />
                      {track.label}
                    </span>
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {track.completed}/{track.total} · {track.percent}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${tone.bar}`}
                      style={{ width: `${track.percent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50/80 p-2.5 text-center dark:bg-slate-950/40">
            <div>
              <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {totals.questions}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">题目</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {totals.attempts}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">作答</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {totals.open_mistakes}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">待掌握</div>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <AccuracyCard
          label="7 天正确率"
          value={formatPercent(accuracy.d7.accuracy)}
          hint={`${accuracy.d7.correct}/${accuracy.d7.total} 题`}
          percent={accuracy.d7.accuracy}
          tone="sky"
        />
        <AccuracyCard
          label="30 天正确率"
          value={formatPercent(accuracy.d30.accuracy)}
          hint={`${accuracy.d30.correct}/${accuracy.d30.total} 题`}
          percent={accuracy.d30.accuracy}
          tone="violet"
        />
        <AccuracyCard
          label="全部正确率"
          value={formatPercent(accuracy.all.accuracy)}
          hint={`${accuracy.all.correct}/${accuracy.all.total} 题`}
          percent={accuracy.all.accuracy}
          tone="emerald"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
              <Icon name="gauge" size={18} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                六维能力雷达
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                按各维度答题正确率计算；未作答维度显示 0。
              </p>
            </div>
          </div>
          <div className="mt-2 flex justify-center">
            <RadarChart rows={radar} />
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
                <Icon name="flame" size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  薄弱标签 Top 5
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  按正确率找出最需要加强的主题。
                </p>
              </div>
            </div>
            {weakTags.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-400">
                还没有薄弱标签，先完成几道题吧。
              </div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {weakTags.map((item) => (
                  <li key={item.tag} className="flex items-center justify-between gap-3 text-sm">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      #{item.tag}
                    </span>
                    <span className="flex-1 text-right text-xs text-slate-500 dark:text-slate-400">
                      {item.correct}/{item.attempts} 正确
                    </span>
                    <span
                      className={`w-14 text-right text-sm font-semibold tabular-nums ${
                        item.accuracy < 60
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {formatPercent(item.accuracy)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
                <Icon name="project" size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  未来 7 天到期预测
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  提前安排复习节奏，避免卡片集中堆积。
                </p>
              </div>
            </div>
            <div className="mt-4 flex h-32 items-end gap-2">
              {upcomingDue.map((day) => (
                <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {day.count || ''}
                  </span>
                  <div
                    className={`w-full max-w-8 rounded-t-md ${
                      day.count > 0
                        ? 'bg-gradient-to-t from-sky-500 to-sky-400'
                        : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                    style={{ height: `${Math.max(4, (day.count / maxUpcoming) * 84)}px` }}
                    title={`${day.date}: ${day.count} 张到期`}
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
