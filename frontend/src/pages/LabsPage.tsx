import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiGet, formatDate } from '../api'
import type { ExperimentItem, LabItem } from '../types'

function LabCard({ lab }: { lab: LabItem }) {
  return (
    <Link
      to={`/labs/${lab.id}`}
      className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-sky-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-slate-500">
            {lab.type === 'visual' ? '可视化' : lab.type === 'code' ? '代码判分' : '实验'} · 约{' '}
            {lab.est_minutes} 分钟 · 难度 {lab.difficulty}/5
          </div>
          <h3 className="mt-1 font-semibold">{lab.title}</h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
            lab.passed
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
              : lab.last_run
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
          }`}
        >
          {lab.passed ? '已通过' : lab.last_run ? '待订正' : '未开始'}
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
        {lab.description}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
        {lab.tags.slice(0, 4).map((tag) => (
          <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
            #{tag}
          </span>
        ))}
        {lab.last_run && (
          <span className="ml-auto">
            最近：{lab.last_run.passed ? '通过' : lab.last_run.status} · {formatDate(lab.last_run.created_at)}
          </span>
        )}
      </div>
    </Link>
  )
}

export function LabsPage() {
  const labsQuery = useQuery<{ items: LabItem[]; total: number }>({
    queryKey: ['labs'],
    queryFn: () => apiGet('/api/labs'),
  })
  const experimentsQuery = useQuery<{ items: ExperimentItem[]; total: number }>({
    queryKey: ['experiments'],
    queryFn: () => apiGet('/api/experiments'),
  })

  if (labsQuery.isLoading || experimentsQuery.isLoading) {
    return <div className="p-8 text-sm text-slate-500">正在加载实验室…</div>
  }
  if (labsQuery.error || experimentsQuery.error || !labsQuery.data || !experimentsQuery.data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{(labsQuery.error ?? experimentsQuery.error)?.message ?? '未知错误'}
      </div>
    )
  }

  const visualLabs = labsQuery.data.items.filter((lab) => lab.type === 'visual')
  const codeLabs = labsQuery.data.items.filter((lab) => lab.type === 'code')
  const experiments = experimentsQuery.data.items
  const total = visualLabs.length + codeLabs.length + experiments.length
  const passedCount =
    visualLabs.filter((lab) => lab.passed).length +
    codeLabs.filter((lab) => lab.passed).length +
    experiments.filter((item) => item.passed).length

  return (
    <div className="space-y-7 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">实验室</h1>
          <p className="mt-1 text-sm text-slate-500">
            把公式变成可操作实验：可视化 → 手写代码 → 一键跑 CPU 对照实验。
          </p>
        </div>
        <div className="rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
          已通过 {passedCount}/{total}
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">可视化实验台</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visualLabs.map((lab) => (
            <LabCard key={lab.id} lab={lab} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">代码判分</h2>
        <p className="text-sm text-slate-500">
          在本地沙箱中写 Python 函数并运行 pytest；失败时可查看断言与三级提示。
        </p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {codeLabs.map((lab) => (
            <LabCard key={lab.id} lab={lab} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">MiniMind 风格 CPU 实验</h2>
            <p className="text-sm text-slate-500">
              白名单命令一键运行，纯标准库、可复现，输出 JSON 表格与图表。
            </p>
          </div>
          <Link
            to="/labs/experiments"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            打开实验台 →
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {experiments.map((experiment) => (
            <Link
              key={experiment.id}
              to="/labs/experiments"
              className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-sky-400 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{experiment.title}</h3>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
                    experiment.passed
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  {experiment.passed ? '已运行' : '未运行'}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                {experiment.description}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
