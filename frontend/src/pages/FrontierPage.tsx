import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiGet, apiPost } from '../api'
import { Icon } from '../components/Icon'
import type { FrontierEntry, FrontierListResponse } from '../types'

const CATEGORY_STYLES: Record<string, string> = {
  architecture: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  training: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  inference: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  agent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  eval: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  safety: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  data: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
}

const SOURCE_TYPE_LABELS: Record<string, string> = {
  paper: '论文',
  tech_report: '技术报告',
  blog: '工程博客',
  release: '规范 / 发布',
}

function chipClass(active: boolean): string {
  return active
    ? 'inline-flex items-center gap-1.5 rounded-full border border-sky-500 bg-sky-600 px-3 py-1 text-xs font-medium text-white shadow-sm'
    : 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300'
}

function RelevanceStars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500" title={`面试相关度 ${value}/5`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Icon
          key={index}
          name={index <= value ? 'star-filled' : 'star'}
          size={11}
        />
      ))}
    </span>
  )
}

function EntryDetail({
  entry,
  onSelect,
  onToggleRead,
  onToggleSaved,
  pending,
}: {
  entry: FrontierEntry
  onSelect: (entryId: string) => void
  onToggleRead: () => void
  onToggleSaved: () => void
  pending: boolean
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded-full px-2.5 py-0.5 font-medium ${CATEGORY_STYLES[entry.category] ?? ''}`}>
          {entry.category_name}
        </span>
        <span className="text-slate-400">{entry.date}</span>
        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-slate-500 dark:border-slate-700">
          {SOURCE_TYPE_LABELS[entry.source_type] ?? entry.source_type}
        </span>
        {entry.status === 'verified' && (
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Icon name="check-circle" size={12} />
            已核验
          </span>
        )}
      </div>

      <h2 className="mt-3 text-xl font-bold leading-snug tracking-tight sm:text-2xl">
        {entry.title}
      </h2>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          面试相关度 <RelevanceStars value={entry.interview_relevance} />
          <span className="font-medium text-amber-600 dark:text-amber-400">
            {entry.interview_relevance}/5
          </span>
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={onToggleRead}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
            entry.read
              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
              : 'border border-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:hover:text-emerald-300'
          }`}
        >
          <Icon name={entry.read ? 'check-circle' : 'check'} size={14} />
          {entry.read ? '已读' : '标记已读'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onToggleSaved}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
            entry.saved
              ? 'bg-violet-600 text-white hover:bg-violet-500'
              : 'border border-slate-300 hover:border-violet-400 hover:text-violet-700 dark:border-slate-700 dark:hover:text-violet-300'
          }`}
        >
          <Icon name={entry.saved ? 'star-filled' : 'star'} size={14} />
          {entry.saved ? '已收藏' : '收藏'}
        </button>
        <a
          href={entry.source_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:hover:text-sky-300"
        >
          <Icon name="book" size={14} />
          查看原始来源 ↗
        </a>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {entry.summary}
      </p>

      <div className="mt-4 space-y-3">
        <section className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950/50">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Icon name="sparkles" size={14} className="text-sky-500" />
            为什么值得关注
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {entry.why_it_matters}
          </p>
        </section>

        <section className="rounded-xl border border-violet-200 bg-violet-50/60 p-3.5 dark:border-violet-900 dark:bg-violet-950/20">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">
            <Icon name="chat" size={14} />
            面试怎么问
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {entry.interview_angle}
          </p>
        </section>
      </div>

      {entry.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {entry.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/40"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {entry.linked_units_info.length > 0 && (
        <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            关联基础单元
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {entry.linked_units_info.map((unit) => (
              <Link
                key={unit.id}
                to={`/units/${unit.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800 transition hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300"
              >
                <Icon name="blocks" size={13} />
                {unit.title}
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(entry.additional_sources?.length ?? 0) > 0 && (
        <section className="mt-4 text-[11px] text-slate-500">
          <span className="text-slate-400">更多来源：</span>
          {entry.additional_sources.map((url) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="mr-2 break-all text-sky-600 underline underline-offset-2 dark:text-sky-400"
            >
              {url}
            </a>
          ))}
        </section>
      )}

      {(entry.related?.length ?? 0) > 0 && (
        <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            相关前沿
          </h3>
          <div className="mt-2 space-y-1.5">
            {entry.related?.map((related) => (
              <button
                key={related.id}
                type="button"
                onClick={() => onSelect(related.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-600 transition hover:bg-slate-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-300"
              >
                <span className="truncate">{related.title}</span>
                <span className="shrink-0 text-slate-400">→</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export function FrontierPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = searchParams.get('entry')
  const [category, setCategory] = useState('all')
  const [minRelevance, setMinRelevance] = useState('all')
  const [query, setQuery] = useState('')
  const queryClient = useQueryClient()

  const listParams = useMemo(() => {
    const params = new URLSearchParams()
    if (category !== 'all') params.set('category', category)
    if (minRelevance !== 'all') params.set('min_relevance', minRelevance)
    if (query.trim()) params.set('q', query.trim())
    return params.toString()
  }, [category, minRelevance, query])

  const listQuery = useQuery<FrontierListResponse>({
    queryKey: ['frontier', listParams],
    queryFn: () =>
      apiGet(`/api/frontier${listParams ? `?${listParams}` : ''}`),
  })

  const detailQuery = useQuery<FrontierEntry>({
    queryKey: ['frontier-entry', selectedId],
    queryFn: () =>
      apiGet(`/api/frontier/${encodeURIComponent(selectedId ?? '')}`),
    enabled: Boolean(selectedId),
  })

  const progressMutation = useMutation({
    mutationFn: ({
      entryId,
      read,
      saved,
    }: {
      entryId: string
      read?: boolean
      saved?: boolean
    }) =>
      apiPost<FrontierEntry>(`/api/frontier/${encodeURIComponent(entryId)}/read`, {
        read,
        saved,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['frontier-entry', updated.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['frontier'] })
    },
  })

  const selectEntry = (entryId: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('entry', entryId)
    setSearchParams(next, { replace: true })
  }

  const clearFilters = () => {
    setCategory('all')
    setMinRelevance('all')
    setQuery('')
  }

  useEffect(() => {
    if (selectedId) return
    const first = listQuery.data?.items[0]
    if (first) {
      const next = new URLSearchParams(searchParams)
      next.set('entry', first.id)
      setSearchParams(next, { replace: true })
    }
  }, [listQuery.data, searchParams, selectedId, setSearchParams])

  const hasFilters = category !== 'all' || minRelevance !== 'all' || query.trim() !== ''
  const stats = listQuery.data?.stats

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-indigo-300/20 blur-3xl dark:bg-indigo-700/15" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-800/15" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-indigo-800 backdrop-blur dark:border-indigo-900 dark:bg-slate-900/60 dark:text-indigo-200">
              <Icon name="sparkles" size={14} />
              FRONTIER RADAR · 2026 前沿观察
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">前沿雷达</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              把前沿技术映射回基础知识：每条都有一手来源、日期、面试相关度与关联单元。
              回答的不是“又出了什么名词”，而是“它改了什么、值不值得学、面试会怎么问”。
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="layers" size={13} className="text-indigo-500" />
                {stats?.verified ?? '—'} 条已验证条目
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="check" size={13} className="text-emerald-500" />
                {stats?.read ?? 0} 条已读
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="star" size={13} className="text-violet-500" />
                {stats?.saved ?? 0} 条已收藏
              </span>
            </div>
          </div>
          <div className="hidden h-20 w-20 rotate-3 items-center justify-center rounded-2xl bg-white/80 text-indigo-600 shadow-sm ring-1 ring-indigo-100 sm:flex dark:bg-slate-900/70 dark:text-indigo-300 dark:ring-slate-800">
            <Icon name="sparkles" size={36} />
          </div>
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <label htmlFor="frontier-search" className="sr-only">
              搜索前沿
            </label>
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              id="frontier-search"
              aria-label="搜索前沿"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索标题、技术要点或标签…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-9 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950/50 dark:focus:border-indigo-700 dark:focus:bg-slate-950 dark:focus:ring-indigo-950"
            />
            {query && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          <div className="text-xs text-slate-400">
            共 {listQuery.data?.total ?? 0} 条 · 草稿不进入主列表
          </div>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-10 shrink-0 text-[11px] font-medium text-slate-400">方向</span>
            <button
              type="button"
              aria-label="全部方向"
              onClick={() => setCategory('all')}
              className={chipClass(category === 'all')}
            >
              全部
            </button>
            {(listQuery.data?.categories ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`方向 ${item.name}`}
                onClick={() => setCategory(item.id)}
                className={chipClass(category === item.id)}
              >
                {item.name}
                <span className="opacity-60">{item.count}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-10 shrink-0 text-[11px] font-medium text-slate-400">相关度</span>
            {[
              ['all', '全部'],
              ['3', '≥ 3'],
              ['4', '≥ 4'],
              ['5', '5'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-label={`相关度 ${label}`}
                onClick={() => setMinRelevance(value)}
                className={chipClass(minRelevance === value)}
              >
                {label}
              </button>
            ))}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-1 inline-flex items-center gap-1 text-xs text-sky-600 hover:underline dark:text-sky-400"
              >
                <Icon name="x-circle" size={13} />
                重置筛选
              </button>
            )}
          </div>
        </div>
      </section>

      {listQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          正在加载前沿雷达…
        </div>
      ) : listQuery.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          加载失败：{listQuery.error instanceof Error ? listQuery.error.message : '未知错误'}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.02fr] lg:items-start">
          <div className="space-y-3">
            {(listQuery.data?.items.length ?? 0) === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                  <Icon name="search" size={22} />
                </div>
                <div className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
                  没有符合当前筛选条件的前沿条目
                </div>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
                >
                  重置筛选
                </button>
              </div>
            ) : (
              listQuery.data?.items.map((entry) => {
                const active = selectedId === entry.id
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => selectEntry(entry.id)}
                    className={`block w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-indigo-400 bg-indigo-50/50 shadow-sm ring-2 ring-indigo-100 dark:border-indigo-600 dark:bg-indigo-950/30 dark:ring-indigo-950'
                        : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-slate-400">{entry.date}</span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${CATEGORY_STYLES[entry.category] ?? ''}`}>
                        {entry.category_name}
                      </span>
                      {entry.read && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <Icon name="check" size={11} />
                          已读
                        </span>
                      )}
                      {entry.saved && (
                        <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400">
                          <Icon name="star-filled" size={11} />
                          已收藏
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-bold leading-snug">{entry.title}</h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {entry.summary}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {entry.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        面试相关度 <RelevanceStars value={entry.interview_relevance} />
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="lg:sticky lg:top-20">
            {selectedId === null ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40">
                <Icon name="sparkles" size={28} className="mx-auto mb-2 text-indigo-400" />
                选择左侧条目查看技术要点、面试问法与关联基础单元。
              </div>
            ) : detailQuery.isLoading && !detailQuery.data ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                正在加载条目详情…
              </div>
            ) : detailQuery.error || !detailQuery.data ? (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                无法加载条目：{detailQuery.error instanceof Error ? detailQuery.error.message : '未知错误'}
              </div>
            ) : (
              <EntryDetail
                entry={detailQuery.data}
                onSelect={selectEntry}
                onToggleRead={() =>
                  progressMutation.mutate({
                    entryId: detailQuery.data.id,
                    read: !detailQuery.data.read,
                  })
                }
                onToggleSaved={() =>
                  progressMutation.mutate({
                    entryId: detailQuery.data.id,
                    saved: !detailQuery.data.saved,
                  })
                }
                pending={progressMutation.isPending}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
