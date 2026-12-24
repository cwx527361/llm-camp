import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { apiGet } from '../api'
import { Icon } from '../components/Icon'
import type { FrameworkInfo, LaneInfo, LearningSpace, SpaceLaneContent } from '../types'

const KIND_LABEL: Record<string, string> = {
  bridge: '桥接层',
  core: '核心主线',
  domain: '工程领域',
  crosscutting: '横向贯穿',
}

const LANE_ORDER: { key: 'theory' | 'lab' | 'engineering'; code: string; name: string }[] = [
  { key: 'theory', code: 'T', name: '理论线' },
  { key: 'lab', code: 'L', name: '实验落地线' },
  { key: 'engineering', code: 'E', name: '工程实践线' },
]

function FrameworkCard({ framework }: { framework: FrameworkInfo }) {
  return (
    <a
      href={framework.official_url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-xl border border-slate-200 bg-white p-3 transition hover:border-violet-400 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{framework.name}</span>
        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] text-violet-800 dark:bg-violet-950 dark:text-violet-200">
          {framework.kind}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{framework.summary}</p>
      <div className="mt-1.5 text-[11px] text-sky-600">官方文档 / 站点 ↗</div>
    </a>
  )
}

export function SpaceDetailPage() {
  const { spaceId = '' } = useParams()
  const { data: space, isLoading, error } = useQuery<LearningSpace>({
    queryKey: ['space', spaceId],
    queryFn: () => apiGet(`/api/spaces/${encodeURIComponent(spaceId)}`),
    enabled: Boolean(spaceId),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载学习空间…</div>
  if (error || !space) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载空间：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <Link to="/spaces" className="text-sky-600 underline">
          ← 返回学习空间
        </Link>
      </div>
    )
  }

  const lanesMeta: Record<string, LaneInfo> = space.lanes_meta ?? {}
  const isActive = space.status === 'active'

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/spaces" className="text-slate-500 hover:text-sky-600">
          ← 全部学习空间
        </Link>
        <div className="flex gap-3 text-xs">
          {space.prerequisites_info.map((item) => (
            <Link key={item.id} to={`/spaces/${item.id}`} className="text-slate-500 hover:text-sky-600">
              先修：
              <Icon
                name={item.icon}
                size={14}
                className="mx-1 text-sky-600 dark:text-sky-300"
              />
              {item.name}
            </Link>
          ))}
        </div>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-50 text-3xl ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-800">
              <Icon name={space.icon} size={30} className="text-sky-600 dark:text-sky-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                  {KIND_LABEL[space.kind] ?? space.kind}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 ${
                    isActive
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  {isActive ? '已上线' : '规划中'}
                </span>
                <span className="text-slate-400">约 {space.estimated_weeks} 周</span>
              </div>
              <h1 className="mt-1 text-2xl font-bold">{space.name}</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{space.tagline}</p>
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{space.goal}</p>
        {space.audience && (
          <p className="mt-1 text-xs text-slate-500">适合：{space.audience}</p>
        )}

        {space.outcomes.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-semibold">学完你能</div>
            <ul className="mt-1 grid gap-1 text-sm text-slate-600 md:grid-cols-2 dark:text-slate-300">
              {space.outcomes.map((outcome) => (
                <li key={outcome} className="flex gap-1.5">
                  <span className="shrink-0 text-sky-500">
                    <Icon name="check" size={14} />
                  </span>
                  <span>{outcome}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {space.progress.curriculum_available ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">学习路线已上线</div>
                <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {space.curriculum_meta?.stage_count ?? 0} 个阶段 ·{' '}
                  {space.curriculum_meta?.totals.modules ?? 0} 个模块 ·{' '}
                  {space.progress.completed_items}/{space.progress.items} 学习项已完成
                  （{space.progress.percent}%）
                </div>
              </div>
              <Link
                to="/roadmap"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
              >
                进入学习路线 →
              </Link>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${space.progress.percent}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              {space.progress.completed_units}/{space.progress.units} 个深度单元 ·{' '}
              {space.progress.completed_lessons}/{space.progress.lessons} 篇站内讲义
            </div>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-300">
            这个空间的章节正在按「三主一辅」逐步落地。下方是已确定的定位、三条主线与工具框架；后续会加入 T/L/E 章节、实验与工程交付任务。
          </div>
        )}
      </header>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">三条主线</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            同一个空间里，理论线懂原理、实验落地线做验证、工程实践线交付成果。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {LANE_ORDER.map((lane) => {
            const content: SpaceLaneContent = space.lanes[lane.key]
            const info = lanesMeta[lane.key]
            return (
              <article
                key={lane.key}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-sky-100 px-1.5 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                    {info?.code ?? lane.code}
                  </span>
                  <h3 className="font-semibold">{info?.name ?? lane.name}</h3>
                </div>
                {info?.question && <div className="mt-1 text-[11px] text-slate-500">{info.question}</div>}
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {content.summary}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {content.outcomes.map((outcome) => (
                    <li key={outcome} className="flex gap-1.5">
                      <span className="shrink-0 text-sky-500">→</span>
                      <span>{outcome}</span>
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </div>
      </section>

      {space.frameworks.length > 0 && (
        <section className="rounded-xl border border-violet-200 bg-violet-50/30 p-5 dark:border-violet-900 dark:bg-violet-950/20">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                {space.framework_lane_meta?.code ?? 'F'} ·{' '}
                {space.framework_lane_meta?.name ?? '工具与框架辅线'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {space.framework_lane_meta?.description ??
                  '工具/SDK 的用法、坑与选型：按章节需要即用即学，不在主线进度中单独计分。'}
              </p>
            </div>
            <span className="text-xs text-slate-500">{space.frameworks.length} 个工具卡</span>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {space.frameworks.map((framework) => (
              <FrameworkCard key={framework.id} framework={framework} />
            ))}
          </div>
        </section>
      )}

      {space.related_info.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">相关空间</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {space.related_info.map((item) => (
              <Link
                key={item.id}
                to={`/spaces/${item.id}`}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs hover:border-sky-400 dark:border-slate-700"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Icon name={item.icon} size={14} className="text-sky-600 dark:text-sky-300" />
                  {item.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(space.mastery_levels ?? []).length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">掌握度路径</h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {(space.mastery_levels ?? []).map((level, index) => (
              <span key={level.key} className="flex items-center gap-1.5" title={level.description}>
                <span className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700">
                  {level.label}
                </span>
                {index < (space.mastery_levels ?? []).length - 1 && (
                  <span className="text-slate-300">→</span>
                )}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
