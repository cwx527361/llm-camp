import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import { Icon } from '../components/Icon'
import type { LearningSpace, SpacesResponse } from '../types'

const KIND_LABEL: Record<string, string> = {
  bridge: '桥接层',
  core: '核心主线',
  domain: '工程领域',
  crosscutting: '横向贯穿',
}

const KIND_STYLE: Record<string, string> = {
  bridge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  core: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  domain: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  crosscutting: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
}

function SpaceCard({ space }: { space: LearningSpace }) {
  const isActive = space.status === 'active'
  return (
    <Link
      to={`/spaces/${space.id}`}
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-sky-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-xl ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-800">
            <span className="text-sky-600 dark:text-sky-300">
              <Icon name={space.icon} size={24} />
            </span>
          </div>
          <div>
            <h2 className="text-lg font-semibold">{space.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={`rounded-full px-2 py-0.5 ${KIND_STYLE[space.kind] ?? ''}`}>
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
              {space.estimated_weeks > 0 && (
                <span className="text-slate-400">约 {space.estimated_weeks} 周</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {space.tagline}
      </p>

      {space.outcomes.length > 0 && (
        <ul className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
          {space.outcomes.slice(0, 2).map((outcome) => (
            <li key={outcome} className="flex gap-1.5">
              <span className="shrink-0 text-sky-500">
                <Icon name="check" size={14} />
              </span>
              <span>{outcome}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 space-y-1 rounded-lg bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950/50">
        {(['theory', 'lab', 'engineering'] as const).map((lane) => (
          <div key={lane} className="flex gap-2">
            <span className="w-4 shrink-0 font-semibold text-sky-600 dark:text-sky-400">
              {lane === 'theory' ? 'T' : lane === 'lab' ? 'L' : 'E'}
            </span>
            <span className="line-clamp-1 text-slate-500">{space.lane_summaries[lane]}</span>
          </div>
        ))}
        <div className="flex gap-2">
          <span className="w-4 shrink-0 font-semibold text-violet-600 dark:text-violet-400">F</span>
          <span className="text-slate-500">
            工具与框架辅线 · {space.framework_count} 个工具卡
          </span>
        </div>
      </div>

      {space.progress.curriculum_available ? (
        <div className="mt-3">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">
              学习进度 {space.progress.completed_items}/{space.progress.items}
            </span>
            <span className="font-medium">{space.progress.percent}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${space.progress.percent}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3 text-xs text-slate-400">三主一辅结构已就绪，章节内容规划中</div>
      )}

      {space.prerequisites_info.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span>先修：</span>
          {space.prerequisites_info.map((item) => (
            <span
              key={item.id}
              className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700"
            >
              <span className="inline-flex items-center gap-1">
                <Icon name={item.icon} size={13} className="text-sky-600 dark:text-sky-300" />
                {item.name}
              </span>
            </span>
          ))}
        </div>
      )}
    </Link>
  )
}

export function SpacesPage() {
  const { data, isLoading, error } = useQuery<SpacesResponse>({
    queryKey: ['spaces'],
    queryFn: () => apiGet('/api/spaces'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载学习空间…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="rounded-2xl border border-slate-200 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30">
        <div className="text-xs font-medium uppercase tracking-wide text-violet-700 dark:text-violet-300">
          Learning Spaces · {data.total} 个空间 · {data.frameworks_total} 个工具框架
        </div>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">学习空间地图</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          每个空间都由同一条学习内核驱动：<strong>三主一辅</strong>——理论线 T
          懂原理、实验落地线 L 做最小验证、工程实践线 E 交付真实成果；工具与框架辅线 F
          按需即用即学。先从任意一个空间开始，不必一次学完所有线。
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(['theory', 'lab', 'engineering'] as const).map((lane) => {
            const info = data.lanes[lane]
            return (
              <div
                key={lane}
                className="rounded-xl border border-slate-200 bg-white/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="rounded-md bg-sky-100 px-1.5 text-xs text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                    {info.code}
                  </span>
                  {info.name}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{info.question}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{info.description}</p>
              </div>
            )
          })}
          {data.framework_lane && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/30">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="rounded-md bg-violet-100 px-1.5 text-xs text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                  {data.framework_lane.code}
                </span>
                {data.framework_lane.name}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{data.framework_lane.question}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                {data.framework_lane.description}
              </p>
            </div>
          )}
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">掌握度路径（每个空间通用）</h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {data.mastery_levels.map((level, index) => (
              <span key={level.key} className="flex items-center gap-1.5" title={level.description}>
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-800 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                  {level.label}
                </span>
                {index < data.mastery_levels.length - 1 && (
                  <span className="text-slate-300">→</span>
                )}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            完成不等于点过已读：T 看测验/口述，L 看可复现实验，E 看交付与复盘，F 看能否在工程中用过。
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">新手模式（设计原则）</h2>
          <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            {data.newbie_mode.slice(0, 4).map((item) => (
              <li key={item} className="flex gap-1.5">
                <span className="shrink-0 text-emerald-500">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.items.map((space) => (
          <SpaceCard key={space.id} space={space} />
        ))}
      </section>
    </div>
  )
}
