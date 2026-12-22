import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import type { RoadmapResponse, UnitSummary } from '../types'
import { TRACK_LABELS, TRACK_ORDER } from '../types'

const STATE_STYLE: Record<string, string> = {
  done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  available: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  locked: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
}

const STATE_LABEL: Record<string, string> = {
  done: '已完成',
  available: '可学习',
  locked: '待解锁',
}

function UnitCard({ unit, prerequisites }: { unit: UnitSummary; prerequisites: string[] }) {
  const isLocked = unit.state === 'locked'
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-slate-500">
            {unit.track === 'tool' ? `工具线` : unit.track === 'principle' ? `原理线` : `前沿线`}{' '}
            · Stage {unit.stage} · {unit.est_minutes} 分钟
          </div>
          <h3 className="mt-1 font-semibold">{unit.title}</h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
            STATE_STYLE[unit.state ?? 'available'] ?? STATE_STYLE.available
          }`}
        >
          {STATE_LABEL[unit.state ?? 'available'] ?? unit.state}
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{unit.summary}</p>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
        <span>难度 {'★'.repeat(unit.difficulty)}</span>
        {unit.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
            #{tag}
          </span>
        ))}
      </div>
      {isLocked && prerequisites.length > 0 && (
        <div className="mt-3 text-xs text-slate-500">
          前置：{prerequisites.join('、')}
        </div>
      )}
      {unit.state === 'done' && unit.progress.confidence && (
        <div className="mt-3 text-xs text-emerald-700 dark:text-emerald-300">
          完成信心：{unit.progress.confidence}/5
        </div>
      )}
    </>
  )

  if (isLocked) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 opacity-80 dark:border-slate-800 dark:bg-slate-900/40">
        {content}
      </div>
    )
  }
  return (
    <Link
      to={`/units/${unit.slug}`}
      className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-sky-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {content}
    </Link>
  )
}

export function RoadmapPage() {
  const { data, isLoading, error } = useQuery<RoadmapResponse>({
    queryKey: ['roadmap'],
    queryFn: () => apiGet('/api/roadmap'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载学习地图…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const titleByUnit = new Map<string, string>()
  for (const track of data.tracks) {
    for (const unit of track.units) titleByUnit.set(unit.id, unit.title)
  }
  const tracks = [...data.tracks].sort(
    (a, b) => (TRACK_ORDER[a.track] ?? 9) - (TRACK_ORDER[b.track] ?? 9),
  )

  return (
    <div className="space-y-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">学习地图</h1>
          <p className="mt-1 text-sm text-slate-500">
            三轨并行：工具线学「怎么用」，原理线懂「为什么」，前沿线追「最新演进」。
          </p>
        </div>
        <div className="min-w-52 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex justify-between text-sm">
            <span>总进度</span>
            <span className="font-semibold">
              {data.completed}/{data.total}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${data.total ? (data.completed / data.total) * 100 : 0}%` }}
            />
          </div>
        </div>
      </header>

      {tracks.map((track) => (
        <section key={track.track} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {TRACK_LABELS[track.track] ?? track.track}
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>
                {track.completed}/{track.total}
              </span>
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-500"
                  style={{ width: `${track.percent}%` }}
                />
              </div>
              <span>{track.percent}%</span>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {track.units.map((unit) => (
              <UnitCard
                key={unit.id}
                unit={unit}
                prerequisites={unit.prerequisites.map((id) => titleByUnit.get(id) ?? id)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
