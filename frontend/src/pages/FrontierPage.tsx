import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiDelete, apiGet, apiPost, apiSend, formatDate } from '../api'
import { Icon } from '../components/Icon'
import type {
  FrontierEntry,
  FrontierListResponse,
  FrontierRefreshResponse,
  FrontierSubscription,
  FrontierSubscriptionsResponse,
} from '../types'

const CATEGORY_STYLES: Record<string, string> = {
  architecture: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  training: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  inference: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  agent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  eval: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  safety: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  data: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  discovered: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300',
}

const SOURCE_TYPE_LABELS: Record<string, string> = {
  paper: '论文',
  tech_report: '技术报告',
  blog: '工程博客',
  release: '规范 / 发布',
}

const INTERVAL_OPTIONS = [
  { value: 30, label: '每 30 分钟' },
  { value: 60, label: '每小时' },
  { value: 360, label: '每 6 小时' },
  { value: 720, label: '每 12 小时' },
  { value: 1440, label: '每天' },
  { value: 10080, label: '每周' },
]

const SOURCE_LABELS: Record<string, string> = {
  arxiv: 'arXiv 论文',
  hackernews: 'Hacker News',
}

function intervalLabel(minutes: number): string {
  return INTERVAL_OPTIONS.find((option) => option.value === minutes)?.label ?? `每 ${minutes} 分钟`
}

function subscriptionStatusLabel(status: string | null): string {
  if (status === 'ok') return '上次刷新成功'
  if (status === 'partial') return '部分来源失败'
  if (status === 'error') return '上次刷新失败'
  return '尚未刷新'
}

function subscriptionStatusTone(status: string | null): string {
  if (status === 'ok') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
  if (status === 'partial') return 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
  if (status === 'error') return 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
  return 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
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
        {entry.origin === 'discovered' ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-100 px-2 py-0.5 font-medium text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">
            <Icon name="sparkles" size={12} />
            自动检索{entry.keyword ? ` · ${entry.keyword}` : ''}
          </span>
        ) : entry.status === 'verified' ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Icon name="check-circle" size={12} />
            已核验
          </span>
        ) : null}
      </div>

      <h2 className="mt-3 text-xl font-bold leading-snug tracking-tight sm:text-2xl">
        {entry.title}
      </h2>
      {(entry.authors?.length ?? 0) > 0 && (
        <div className="mt-1.5 text-xs text-slate-500">
          作者：{entry.authors?.slice(0, 5).join('、')}
          {(entry.authors?.length ?? 0) > 5 ? ' 等' : ''}
        </div>
      )}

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
      {entry.origin === 'discovered' && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          卡片摘要来自外部检索结果的自动整理，可能存在遗漏或偏差；请以原始论文/讨论为准，精读后再决定是否沉淀为知识卡片。
        </p>
      )}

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
  const [newKeyword, setNewKeyword] = useState('')
  const [newSources, setNewSources] = useState<string[]>(['arxiv'])
  const [newInterval, setNewInterval] = useState('360')
  const [newMaxResults, setNewMaxResults] = useState('6')
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null)
  const [refreshNotice, setRefreshNotice] = useState<{ text: string; error: boolean } | null>(null)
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

  const subscriptionsQuery = useQuery<FrontierSubscriptionsResponse>({
    queryKey: ['frontier-subscriptions'],
    queryFn: () => apiGet('/api/frontier/subscriptions'),
  })

  const refreshSubscriptionMutation = useMutation({
    mutationFn: (subscriptionId: string) =>
      apiPost<FrontierRefreshResponse>(
        `/api/frontier/subscriptions/${encodeURIComponent(subscriptionId)}/refresh`,
      ),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['frontier-subscriptions'] })
      void queryClient.invalidateQueries({ queryKey: ['frontier'] })
      void queryClient.invalidateQueries({ queryKey: ['frontier-entry'] })
      const hasErrors = result.errors.length > 0
      setRefreshNotice({
        text: hasErrors
          ? `已刷新「${result.subscription.keyword}」：获取 ${result.fetched_count} 条（新增 ${result.new_count} 条）；${result.errors.join('；')}`
          : `已刷新「${result.subscription.keyword}」：获取 ${result.fetched_count} 条（新增 ${result.new_count} 条）`,
        error: hasErrors,
      })
    },
    onError: (error) => {
      setRefreshNotice({
        text: `刷新失败：${error instanceof Error ? error.message : '未知错误'}`,
        error: true,
      })
    },
  })

  const createSubscriptionMutation = useMutation({
    mutationFn: (body: {
      keyword: string
      sources: string[]
      interval_minutes: number
      max_results: number
    }) => apiPost<FrontierSubscription>('/api/frontier/subscriptions', body),
  })

  const toggleSubscriptionMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      apiSend<FrontierSubscription>(
        `/api/frontier/subscriptions/${encodeURIComponent(id)}`,
        'PATCH',
        { enabled },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['frontier-subscriptions'] })
    },
  })

  const deleteSubscriptionMutation = useMutation({
    mutationFn: (subscriptionId: string) =>
      apiDelete(`/api/frontier/subscriptions/${encodeURIComponent(subscriptionId)}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['frontier-subscriptions'] })
      void queryClient.invalidateQueries({ queryKey: ['frontier'] })
      setRefreshNotice(null)
    },
  })

  const handleAddSubscription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubscriptionError(null)
    setRefreshNotice(null)
    const keyword = newKeyword.trim()
    if (!keyword) {
      setSubscriptionError('请输入要追踪的关键词')
      return
    }
    if (newSources.length === 0) {
      setSubscriptionError('至少选择一个检索来源')
      return
    }
    try {
      const created = await createSubscriptionMutation.mutateAsync({
        keyword,
        sources: newSources,
        interval_minutes: Number(newInterval),
        max_results: Number(newMaxResults),
      })
      setNewKeyword('')
      await refreshSubscriptionMutation.mutateAsync(created.id)
    } catch (error) {
      setSubscriptionError(error instanceof Error ? error.message : '添加订阅失败')
    }
  }

  const toggleSource = (source: string) => {
    setNewSources((current) =>
      current.includes(source)
        ? current.filter((value) => value !== source)
        : [...current, source],
    )
  }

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
                {stats ? stats.verified + (stats.live ?? 0) : '—'} 条可读条目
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

      <section className="space-y-4 rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-sm sm:p-5 dark:border-indigo-900/60 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">
              AUTO RADAR
            </div>
            <h2 className="mt-1 text-lg font-bold">关键词订阅 · 自动追踪最新论文与讨论</h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
              配置你关心的关键词、来源和刷新间隔；后台调度会定时检索 arXiv 与 Hacker News，
              把结果整理成「摘要卡片」。新条目会出现在下方列表，请打开原文核对后再沉淀为知识。
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/40">
            <Icon
              name={subscriptionsQuery.data?.scheduler_enabled ? 'check-circle' : 'alert'}
              size={13}
              className={
                subscriptionsQuery.data?.scheduler_enabled
                  ? 'text-emerald-500'
                  : 'text-amber-500'
              }
            />
            {subscriptionsQuery.data?.scheduler_enabled
              ? '后台定时调度已启用'
              : '后台调度未启用（可手动刷新）'}
          </span>
        </div>

        <form onSubmit={handleAddSubscription} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="订阅关键词"
              value={newKeyword}
              onChange={(event) => setNewKeyword(event.target.value)}
              maxLength={80}
              placeholder="输入关键词，例如 speculative decoding / agent memory / RAG evaluation"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:border-indigo-700 dark:focus:ring-indigo-950"
            />
            <button
              type="submit"
              disabled={createSubscriptionMutation.isPending || refreshSubscriptionMutation.isPending}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="search" size={15} />
              {createSubscriptionMutation.isPending
                ? '正在保存订阅…'
                : refreshSubscriptionMutation.isPending
                  ? '正在搜索最新内容…'
                  : '添加并刷新'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-400">检索来源</span>
              {[
                ['arxiv', 'arXiv 论文'],
                ['hackernews', 'Hacker News'],
              ].map(([value, label]) => (
                <label
                  key={value}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <input
                    type="checkbox"
                    checked={newSources.includes(value)}
                    onChange={() => toggleSource(value)}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  {label}
                </label>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">定时刷新</span>
              <select
                aria-label="刷新间隔"
                value={newInterval}
                onChange={(event) => setNewInterval(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
              >
                {INTERVAL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">每次抓取</span>
              <select
                aria-label="每次抓取数量"
                value={newMaxResults}
                onChange={(event) => setNewMaxResults(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
              >
                {[3, 6, 10].map((value) => (
                  <option key={value} value={value}>
                    {value} 条
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            后台每 60 秒检查到期订阅；也可以随时点下方「立即刷新」。外部检索失败时会保留上次结果并记录错误，不影响已有卡片。
          </p>
        </form>

        {subscriptionError && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
            {subscriptionError}
          </div>
        )}
        {refreshNotice && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs ${
              refreshNotice.error
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
            }`}
          >
            {refreshNotice.text}
          </div>
        )}

        {subscriptionsQuery.isLoading ? (
          <div className="text-xs text-slate-500">正在加载关键词订阅…</div>
        ) : subscriptionsQuery.error ? (
          <div role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            加载订阅失败：{subscriptionsQuery.error instanceof Error ? subscriptionsQuery.error.message : '未知错误'}
          </div>
        ) : (subscriptionsQuery.data?.total ?? 0) === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-3 text-xs leading-relaxed text-slate-500 dark:border-slate-700">
            还没有关键词订阅。试试输入 <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">speculative decoding</code>、
            <code className="mx-1 rounded bg-slate-100 px-1 dark:bg-slate-800">agent memory</code> 或
            <code className="ml-1 rounded bg-slate-100 px-1 dark:bg-slate-800">RAG evaluation</code>，添加后会搜索最新内容并生成摘要卡片。
          </div>
        ) : (
          <ul className="space-y-2">
            {subscriptionsQuery.data?.items.map((sub) => {
              const isRefreshing =
                refreshSubscriptionMutation.isPending &&
                refreshSubscriptionMutation.variables === sub.id
              const isToggling =
                toggleSubscriptionMutation.isPending &&
                toggleSubscriptionMutation.variables?.id === sub.id
              const isDeleting =
                deleteSubscriptionMutation.isPending &&
                deleteSubscriptionMutation.variables === sub.id
              return (
                <li
                  key={sub.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{sub.keyword}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${subscriptionStatusTone(sub.last_status)}`}>
                          {subscriptionStatusLabel(sub.last_status)}
                        </span>
                        {!sub.enabled && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            已暂停
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {sub.sources.map((source) => SOURCE_LABELS[source] ?? source).join(' + ')}
                        {' · '}
                        {intervalLabel(sub.interval_minutes)}
                        {' · '}
                        每次最多 {sub.max_results} 条
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        上次刷新：{sub.last_run_at ? formatDate(sub.last_run_at) : '尚未刷新'}
                        {' · '}获取 {sub.last_fetched_count} 条
                        {sub.enabled && sub.next_run_at ? ` · 下次检查约 ${formatDate(sub.next_run_at)}` : ''}
                      </div>
                      {sub.last_error && (
                        <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                          {sub.last_error}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isRefreshing}
                        onClick={() => refreshSubscriptionMutation.mutate(sub.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:border-indigo-400 disabled:opacity-50 dark:border-indigo-900 dark:bg-slate-900 dark:text-indigo-300"
                      >
                        <Icon name="search" size={13} />
                        {isRefreshing ? '搜索中…' : '立即刷新'}
                      </button>
                      <button
                        type="button"
                        disabled={isToggling}
                        aria-label={`${sub.enabled ? '暂停' : '启用'}订阅 ${sub.keyword}`}
                        onClick={() =>
                          toggleSubscriptionMutation.mutate({
                            id: sub.id,
                            enabled: !sub.enabled,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium transition hover:border-slate-400 disabled:opacity-50 dark:border-slate-700"
                      >
                        {sub.enabled ? '暂停' : '启用'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        aria-label={`删除订阅 ${sub.keyword}`}
                        onClick={() => deleteSubscriptionMutation.mutate(sub.id)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-50 dark:border-slate-800 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:text-rose-300"
                      >
                        {isDeleting ? '删除中…' : '删除'}
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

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
                      {entry.origin === 'discovered' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-100 px-2 py-0.5 font-medium text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">
                          <Icon name="sparkles" size={11} />
                          自动检索
                        </span>
                      )}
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
