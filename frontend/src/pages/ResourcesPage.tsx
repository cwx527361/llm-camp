import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import { Icon } from '../components/Icon'
import type { CurriculumData } from '../types'

type KindStyle = { tile: string; badge: string; icon: string }

const KIND_STYLES: Record<string, KindStyle> = {
  论文: {
    tile: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
    badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    icon: 'layers',
  },
  文档: {
    tile: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    icon: 'book',
  },
  代码: {
    tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    icon: 'terminal',
  },
  代码讲解: {
    tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    icon: 'terminal',
  },
  可视化: {
    tile: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    icon: 'gauge',
  },
  教程: {
    tile: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
    badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    icon: 'compass',
  },
  文章: {
    tile: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
    badge: 'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300',
    icon: 'book',
  },
  视频: {
    tile: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    icon: 'sparkles',
  },
  课程: {
    tile: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
    badge: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
    icon: 'map',
  },
}

const DEFAULT_KIND_STYLE: KindStyle = {
  tile: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  icon: 'book',
}

function chipClass(active: boolean, tone: 'sky' | 'violet') {
  if (active) {
    return `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium text-white shadow-sm ${
      tone === 'sky'
        ? 'border-sky-500 bg-sky-600'
        : 'border-violet-500 bg-violet-600'
    }`
  }
  return 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300'
}

export function ResourcesPage() {
  const { data, isLoading, error } = useQuery<CurriculumData>({
    queryKey: ['curriculum'],
    queryFn: () => apiGet('/api/curriculum'),
  })
  const [stageFilter, setStageFilter] = useState('all')
  const [kindFilter, setKindFilter] = useState('all')
  const [query, setQuery] = useState('')

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载学习资源…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const kinds = [...new Set(data.resources.map((resource) => resource.kind))]
  const keyword = query.trim().toLowerCase()
  const hasFilters = keyword !== '' || stageFilter !== 'all' || kindFilter !== 'all'
  const filtered = data.resources.filter((resource) => {
    if (stageFilter !== 'all' && !resource.stages.some((stage) => stage.id === stageFilter)) {
      return false
    }
    if (kindFilter !== 'all' && resource.kind !== kindFilter) return false
    if (
      keyword &&
      ![resource.title, resource.why, ...resource.tags, ...resource.stages.map((s) => s.title)]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    ) {
      return false
    }
    return true
  })

  const resetFilters = () => {
    setQuery('')
    setStageFilter('all')
    setKindFilter('all')
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-100/80 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-sky-300/25 blur-3xl dark:bg-sky-700/15" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-violet-300/25 blur-3xl dark:bg-violet-800/15" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-sky-800 backdrop-blur dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-200">
              <Icon name="book" size={14} />
              LIBRARY · {data.resources.length} 个精选资源
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">学习资源库</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              按学习阶段精挑课程、论文、文档与代码资源：用外部资料补充输入与视角，
              再回到平台内的单元、讲义与 MiniMind 实践完成理解、练习和验收。
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="layers" size={13} className="text-sky-500" />
                覆盖 {data.stages.length} 个学习阶段
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="compass" size={13} className="text-emerald-500" />
                每个资源都关联站内学习入口
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900/40">
                <Icon name="spark" size={13} className="text-violet-500" />
                原文保留，方便核对与许可追溯
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-3">
            <div className="hidden h-20 w-20 rotate-3 items-center justify-center rounded-2xl bg-white/80 text-sky-600 shadow-sm ring-1 ring-sky-100 sm:flex dark:bg-slate-900/70 dark:text-sky-300 dark:ring-slate-800">
              <Icon name="book" size={36} />
            </div>
            <Link
              to="/roadmap"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white/70 px-3.5 py-2 text-sm font-medium backdrop-blur transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-sky-700 dark:hover:text-sky-300"
            >
              ← 回到学习路线
            </Link>
          </div>
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <label htmlFor="resource-search" className="sr-only">
              搜索资源
            </label>
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              id="resource-search"
              aria-label="搜索资源"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索标题、导读或标签…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-9 text-sm outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-100 dark:border-slate-700 dark:bg-slate-950/50 dark:focus:border-sky-700 dark:focus:bg-slate-950 dark:focus:ring-sky-950"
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
            共 {data.resources.length} 个资源 · 当前显示{' '}
            <span className="font-semibold text-slate-600 dark:text-slate-300">{filtered.length}</span> 个
          </div>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-9 shrink-0 text-[11px] font-medium text-slate-400">阶段</span>
            <button
              type="button"
              aria-label="全部阶段"
              onClick={() => setStageFilter('all')}
              className={chipClass(stageFilter === 'all', 'sky')}
            >
              全部
            </button>
            {data.stages.map((stage) => (
              <button
                key={stage.id}
                type="button"
                aria-label={stage.short_title}
                onClick={() => setStageFilter(stage.id)}
                className={chipClass(stageFilter === stage.id, 'sky')}
              >
                <Icon name={stage.icon} size={13} />
                {stage.short_title}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-9 shrink-0 text-[11px] font-medium text-slate-400">类型</span>
            {['all', ...kinds].map((kind) => (
              <button
                key={kind}
                type="button"
                aria-label={kind === 'all' ? '全部类型' : kind}
                onClick={() => setKindFilter(kind)}
                className={chipClass(kindFilter === kind, 'violet')}
              >
                {kind === 'all' ? '全部' : kind}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {hasFilters ? '筛选结果' : '全部资源'} ·{' '}
          <span className="font-medium text-slate-700 dark:text-slate-300">{filtered.length}</span> 个
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
          >
            <Icon name="x-circle" size={13} />
            重置筛选
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
            <Icon name="search" size={22} />
          </div>
          <div className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
            没有符合当前筛选条件的资源
          </div>
          <p className="mt-1 text-xs text-slate-400">换个关键词，或清除阶段/类型筛选再试一次。</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
          >
            重置筛选
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((resource) => {
            const style = KIND_STYLES[resource.kind] ?? DEFAULT_KIND_STYLE
            const platformModules = resource.modules.filter((module) => module.href)
            return (
              <article
                key={resource.id}
                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg hover:shadow-sky-900/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800 dark:hover:shadow-black/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.tile}`}>
                    <Icon name={style.icon} size={21} />
                  </span>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${style.badge}`}>
                      {resource.kind}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {resource.language === 'zh-CN' ? '中文' : 'EN'} · {resource.license}
                    </span>
                  </div>
                </div>

                <h2 className="mt-4 text-base font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-100">
                  {resource.title}
                </h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {resource.why}
                </p>

                {platformModules.length > 0 && (
                  <div className="mt-4 space-y-1.5">
                    {platformModules.slice(0, 2).map((module) => (
                      <Link
                        key={module.id}
                        to={module.href ?? '#'}
                        className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-sky-600 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-200"
                      >
                        <Icon name="compass" size={14} />
                        <span className="min-w-0 flex-1">在平台内学习：{module.title}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {resource.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-slate-100 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">用于</span>
                    {resource.stages.map((stage) => (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => setStageFilter(stage.id)}
                        className="rounded-full bg-slate-50 px-2 py-0.5 text-sky-700 transition hover:bg-sky-50 hover:text-sky-600 dark:bg-slate-950/60 dark:text-sky-300 dark:hover:bg-sky-950"
                      >
                        {stage.title}
                      </button>
                    ))}
                  </div>
                  <span className="text-slate-400">{resource.modules.length} 个模块</span>
                </div>

                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-[11px] text-slate-400 underline-offset-2 transition hover:text-sky-600 hover:underline dark:hover:text-sky-300"
                >
                  <Icon name="book" size={12} />
                  原文：{resource.title} ↗
                </a>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
