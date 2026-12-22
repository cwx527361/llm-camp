import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import type { RoadmapResponse, UnitSummary } from '../types'
import { TRACK_LABELS, TRACK_ORDER } from '../types'

export function UnitsPage() {
  const [query, setQuery] = useState('')
  const { data, isLoading, error } = useQuery<RoadmapResponse>({
    queryKey: ['roadmap'],
    queryFn: () => apiGet('/api/roadmap'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载单元列表…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const units: UnitSummary[] = data.tracks
    .flatMap((track) => track.units)
    .sort(
      (a, b) =>
        (TRACK_ORDER[a.track] ?? 9) - (TRACK_ORDER[b.track] ?? 9) ||
        a.stage - b.stage ||
        a.order - b.order,
    )
  const keyword = query.trim().toLowerCase()
  const filtered = keyword
    ? units.filter((unit) =>
        [unit.title, unit.summary, ...unit.tags].some((text) =>
          text.toLowerCase().includes(keyword),
        ),
      )
    : units

  return (
    <div className="space-y-5 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">全部单元</h1>
          <p className="mt-1 text-sm text-slate-500">
            共 {units.length} 个单元；按标题、摘要或标签筛选。
          </p>
        </div>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索单元 / 标签…"
          className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
        />
      </header>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
          没有匹配「{query}」的单元。
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {filtered.map((unit, index) => {
            const locked = unit.state === 'locked'
            const body = (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      {TRACK_LABELS[unit.track] ?? unit.track} · Stage {unit.stage}
                    </span>
                    {unit.state === 'done' && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        已完成
                      </span>
                    )}
                    {locked && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800">
                        待解锁
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate font-medium">{unit.title}</div>
                  <div className="truncate text-xs text-slate-500">{unit.summary}</div>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500">
                  <span>约 {unit.est_minutes} 分钟</span>
                  <span>难度 {unit.difficulty}/5</span>
                  {!locked && <span className="text-sky-600">进入 →</span>}
                </div>
              </div>
            )
            return locked ? (
              <div
                key={unit.id}
                className={
                  index > 0 ? 'border-t border-slate-100 opacity-70 dark:border-slate-800' : 'opacity-70'
                }
              >
                {body}
              </div>
            ) : (
              <Link
                key={unit.id}
                to={`/units/${unit.slug}`}
                className={`block transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                  index > 0 ? 'border-t border-slate-100 dark:border-slate-800' : ''
                }`}
              >
                {body}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
