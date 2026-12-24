import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiGet, apiSend, formatPercent } from '../api'
import { Icon } from '../components/Icon'
import { RadarChart } from '../components/RadarChart'
import type { DashboardData, StudyTaskItem } from '../types'

function StatTile({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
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

  return (
    <div className="space-y-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">今日仪表盘</h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.date} · 本地学习数据，只保存在这台电脑
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <Icon name="flame" size={15} />
          连续学习 {data.streak_days} 天
        </div>
      </header>

      {totals.attempts === 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
          还没有答题记录。建议今天先完成「{today.next_unit?.title ?? '第一个单元'}」，再做 3 道题。
          <Link to="/roadmap" className="ml-2 font-medium underline">
            查看学习路线 →
          </Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">今天的 20 分钟</h2>
            <span className="text-xs text-slate-500">到期复习 + 下一单元 + 1 道口述</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Link
              to="/review"
              className="group rounded-lg border border-slate-200 p-3 transition hover:border-sky-400 dark:border-slate-700"
            >
              <div className="text-xs text-slate-500">① 到期复习</div>
              <div className="mt-1 text-2xl font-semibold">{today.due_reviews}</div>
              <div className="mt-1 text-xs text-slate-500 group-hover:text-sky-600">
                {today.due_reviews > 0 ? '进入复习队列 →' : '当前没有到期卡片'}
              </div>
            </Link>
            {today.next_unit ? (
              <Link
                to={`/units/${today.next_unit.slug}`}
                className="group rounded-lg border border-slate-200 p-3 transition hover:border-sky-400 dark:border-slate-700"
              >
                <div className="text-xs text-slate-500">② 下一单元</div>
                <div className="mt-1 line-clamp-2 text-sm font-semibold group-hover:text-sky-600">
                  {today.next_unit.title}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  约 {today.next_unit.est_minutes} 分钟
                </div>
              </Link>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-500 dark:border-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="trophy" size={16} className="text-amber-500" />
                  全部单元已完成
                </span>
              </div>
            )}
            {today.oral_question ? (
              <Link
                to={`/units/${today.oral_question.unit_slug ?? ''}`}
                className="group rounded-lg border border-slate-200 p-3 transition hover:border-sky-400 dark:border-slate-700"
              >
                <div className="text-xs text-slate-500">③ 口述练习</div>
                <div className="mt-1 line-clamp-2 text-sm font-medium group-hover:text-sky-600">
                  {today.oral_question.stem_md}
                </div>
                <div className="mt-1 text-xs text-slate-500">30–90 秒自述 + 要点自评</div>
              </Link>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-500 dark:border-slate-700">
                暂无口述题
              </div>
            )}
          </div>
          {(today.tutor_tasks ?? []).length > 0 && (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-3 dark:border-slate-700">
              <div className="text-xs font-medium text-slate-500">AI 助教计划任务</div>
              <ul className="mt-2 space-y-1.5">
                {(today.tutor_tasks ?? []).map((task) => (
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
                    <span className={task.done ? 'text-slate-400 line-through' : ''}>
                      {task.title}
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-slate-500">
                      {task.minutes} 分钟
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Link to="/roadmap" className="rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              学习路线
            </Link>
            <Link to="/mistakes" className="rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              错题本（{totals.open_mistakes}）
            </Link>
            <Link to="/units" className="rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              全部单元（{totals.units_completed}/{totals.units}）
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">三轨进度</h2>
          <div className="mt-4 space-y-4">
            {data.tracks.map((track) => (
              <div key={track.track}>
                <div className="flex justify-between text-sm">
                  <span>{track.label}</span>
                  <span className="text-slate-500">
                    {track.completed}/{track.total} · {track.percent}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-500"
                    style={{ width: `${track.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <div>
              <div className="text-lg font-semibold">{totals.questions}</div>
              <div className="text-xs text-slate-500">题目</div>
            </div>
            <div>
              <div className="text-lg font-semibold">{totals.attempts}</div>
              <div className="text-xs text-slate-500">作答</div>
            </div>
            <div>
              <div className="text-lg font-semibold">{totals.open_mistakes}</div>
              <div className="text-xs text-slate-500">待掌握</div>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="7 天正确率"
          value={formatPercent(accuracy.d7.accuracy)}
          hint={`${accuracy.d7.correct}/${accuracy.d7.total} 题`}
        />
        <StatTile
          label="30 天正确率"
          value={formatPercent(accuracy.d30.accuracy)}
          hint={`${accuracy.d30.correct}/${accuracy.d30.total} 题`}
        />
        <StatTile
          label="全部正确率"
          value={formatPercent(accuracy.all.accuracy)}
          hint={`${accuracy.all.correct}/${accuracy.all.total} 题`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">六维能力雷达</h2>
          <p className="text-xs text-slate-500">按各维度答题正确率计算；未作答维度显示 0。</p>
          <div className="mt-2 flex justify-center">
            <RadarChart rows={radar} />
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold">薄弱标签 Top 5</h2>
            {weakTags.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">答题后这里会出现需要加强的标签。</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {weakTags.map((item) => (
                  <li key={item.tag} className="flex items-center justify-between gap-3 text-sm">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                      #{item.tag}
                    </span>
                    <span className="flex-1 text-right text-xs text-slate-500">
                      {item.correct}/{item.attempts} 正确
                    </span>
                    <span
                      className={`w-14 text-right font-medium ${
                        item.accuracy < 60 ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {formatPercent(item.accuracy)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold">未来 7 天到期预测</h2>
            <div className="mt-4 flex h-28 items-end gap-2">
              {upcomingDue.map((day) => (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[11px] text-slate-500">{day.count || ''}</span>
                  <div
                    className={`w-full max-w-8 rounded-t bg-sky-500/80 ${
                      day.count === 0 ? 'opacity-20' : ''
                    }`}
                    style={{ height: `${Math.max(4, (day.count / maxUpcoming) * 72)}px` }}
                    title={`${day.date}: ${day.count} 张到期`}
                  />
                  <span className="text-[11px] text-slate-500">{day.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
