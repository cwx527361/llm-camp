import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiGet, apiPost, formatDate } from '../api'
import { CodeLabPanel } from '../components/CodeLabPanel'
import { Icon } from '../components/Icon'
import { AttentionHeatmapLab } from '../components/visuals/AttentionHeatmapLab'
import { KVCacheCalculatorLab } from '../components/visuals/KVCacheCalculatorLab'
import { RopeRotationLab } from '../components/visuals/RopeRotationLab'
import { SamplingPlaygroundLab } from '../components/visuals/SamplingPlaygroundLab'
import { SoftmaxTemperatureLab } from '../components/visuals/SoftmaxTemperatureLab'
import type { VisualLabProps } from '../components/visuals/TaskBar'
import type { LabDetail } from '../types'

const VISUAL_LABS: Record<string, ComponentType<VisualLabProps>> = {
  'softmax-temperature': SoftmaxTemperatureLab,
  'attention-heatmap': AttentionHeatmapLab,
  'rope-rotation': RopeRotationLab,
  'kv-cache-calculator': KVCacheCalculatorLab,
  'sampling-playground': SamplingPlaygroundLab,
}

const TYPE_LABELS: Record<string, string> = {
  visual: '浏览器可视化',
  code: '代码判分',
  experiment: '实验台',
}

export function LabDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const { data: lab, isLoading, error } = useQuery<LabDetail>({
    queryKey: ['lab', id],
    queryFn: () => apiGet(`/api/labs/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载实验室…</div>
  if (error || !lab) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          加载失败：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <Link to="/labs" className="text-sky-600 underline">
          ← 返回实验室
        </Link>
      </div>
    )
  }

  const Visual = VISUAL_LABS[lab.id]
  const completeVisual = async () => {
    await apiPost(`/api/labs/${encodeURIComponent(lab.id)}/complete`)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['labs'] }),
      queryClient.invalidateQueries({ queryKey: ['lab', lab.id] }),
    ])
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6 lg:p-8">
      <div className="flex items-center justify-between text-sm">
        <Link to="/labs" className="text-slate-500 hover:text-sky-600">
          ← 实验室
        </Link>
        <Link to="/units" className="text-xs text-slate-500 hover:text-sky-600">
          关联单元：{lab.unit_id} →
        </Link>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {TYPE_LABELS[lab.type] ?? lab.type}
          </span>
          <span>难度 {lab.difficulty}/5</span>
          <span>约 {lab.est_minutes} 分钟</span>
          {lab.tags.map((tag) => (
            <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700">
              #{tag}
            </span>
          ))}
          {lab.passed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              已通过 <Icon name="check" size={12} />
            </span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold">{lab.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{lab.description}</p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 lg:p-6 dark:border-slate-800 dark:bg-slate-900">
        {lab.type === 'visual' && Visual && (
          <Visual
            task={lab.task ?? '完成本实验的交互目标。'}
            passed={lab.passed}
            onComplete={completeVisual}
          />
        )}
        {lab.type === 'visual' && !Visual && (
          <div className="text-sm text-slate-500">该可视化组件尚未注册到前端。</div>
        )}
        {lab.type === 'code' && <CodeLabPanel key={lab.id} lab={lab} />}
        {lab.type === 'experiment' && (
          <div className="text-sm text-slate-500">
            实验运行请前往 <Link to="/labs/experiments" className="text-sky-600 underline">MiniMind 实验台</Link>。
          </div>
        )}
      </section>

      {lab.recent_runs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">最近运行记录</h2>
          <ul className="mt-2 space-y-1 text-xs text-slate-500">
            {lab.recent_runs.map((run) => (
              <li key={run.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  #{run.id} · {run.kind} · {run.passed ? '通过' : run.status} · {run.duration_ms} ms
                </span>
                <span>{formatDate(run.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
