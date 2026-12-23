import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import type { CurriculumData } from '../types'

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

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-sky-700 dark:text-sky-300">
            Library · {data.resources.length} 个精选资源
          </div>
          <h1 className="mt-1 text-2xl font-bold">学习资源库</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            与学习路线的阶段和模块一一对应：用外部课程/论文补输入，用本地单元与 MiniMind 实践做输出与验收。
          </p>
        </div>
        <Link
          to="/roadmap"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          ← 回到学习路线
        </Link>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="搜索资源"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、导读或标签…"
            className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">阶段</span>
            <button
              type="button"
              aria-label="全部阶段"
              onClick={() => setStageFilter('all')}
              className={`rounded-full border px-2.5 py-1 ${
                stageFilter === 'all'
                  ? 'border-sky-500 bg-sky-600 text-white'
                  : 'border-slate-300 hover:border-sky-400 dark:border-slate-700'
              }`}
            >
              全部
            </button>
            {data.stages.map((stage) => (
              <button
                key={stage.id}
                type="button"
                aria-label={stage.short_title}
                onClick={() => setStageFilter(stage.id)}
                className={`rounded-full border px-2.5 py-1 ${
                  stageFilter === stage.id
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-300 hover:border-sky-400 dark:border-slate-700'
                }`}
              >
                {stage.icon} {stage.short_title}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500">类型</span>
          {['all', ...kinds].map((kind) => (
            <button
              key={kind}
              type="button"
              aria-label={kind === 'all' ? '全部类型' : kind}
              onClick={() => setKindFilter(kind)}
              className={`rounded-full border px-2.5 py-1 ${
                kindFilter === kind
                  ? 'border-violet-500 bg-violet-600 text-white'
                  : 'border-slate-300 hover:border-violet-400 dark:border-slate-700'
              }`}
            >
              {kind === 'all' ? '全部' : kind}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
          没有符合当前筛选条件的资源。
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((resource) => (
            <article
              key={resource.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                  {resource.kind}
                </span>
                <span>{resource.language === 'zh-CN' ? '中文' : 'EN'}</span>
                <span>· {resource.license}</span>
              </div>
              <div className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                {resource.title}
              </div>
              {resource.modules.some((module) => module.href) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {resource.modules
                    .filter((module) => module.href)
                    .slice(0, 2)
                    .map((module) => (
                      <Link
                        key={module.id}
                        to={module.href ?? '#'}
                        className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                      >
                        在平台内学习：{module.title} →
                      </Link>
                    ))}
                </div>
              )}
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {resource.why}
              </p>
              <a
                href={resource.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 text-xs text-slate-500 underline hover:text-sky-600 dark:text-slate-400"
              >
                原文链接：{resource.title} ↗
              </a>
              <div className="mt-3 flex flex-wrap gap-1 text-[10px] text-slate-500">
                {resource.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                    #{tag}
                  </span>
                ))}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">
                用于：
                {resource.stages.map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setStageFilter(stage.id)}
                    className="ml-1 text-sky-600 hover:underline dark:text-sky-400"
                  >
                    {stage.title}
                  </button>
                ))}
                <span className="ml-1 text-slate-400">
                  · {resource.modules.length} 个模块
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
