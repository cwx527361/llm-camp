import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiPost } from '../../api'
import { Icon } from '../Icon'
import type { StudyPlanResult, StudyTaskItem } from '../../types'

export function StudyPlanPanel() {
  const queryClient = useQueryClient()
  const [plan, setPlan] = useState<StudyPlanResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [acceptedTasks, setAcceptedTasks] = useState<StudyTaskItem[] | null>(null)

  async function generate() {
    setLoading(true)
    setError(null)
    setAcceptedTasks(null)
    try {
      const result = await apiPost<StudyPlanResult>('/api/tutor/study-plan')
      setPlan(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '生成计划失败')
    } finally {
      setLoading(false)
    }
  }

  async function accept() {
    if (!plan) return
    setAccepting(true)
    setError(null)
    try {
      const result = await apiPost<{ date: string; tasks: StudyTaskItem[] }>(
        '/api/tutor/study-plan/accept',
        { date: plan.date, tasks: plan.tasks },
      )
      setAcceptedTasks(result.tasks)
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '加入今日任务失败')
    } finally {
      setAccepting(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">今日 20 分钟学习计划</h2>
        <p className="mt-1 text-sm text-slate-500">
          AI 会基于你的到期复习数、薄弱标签和下一单元，安排一份不超过 20 分钟的本地学习任务。
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void generate()}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {loading ? '生成中…（本地模型可能需要一些时间）' : '生成今日计划'}
          </button>
          <span className="text-xs text-slate-500">AI 生成 · 请核对</span>
        </div>
        {error && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </div>
        )}
      </section>

      {plan && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">计划 · {plan.date}</h3>
            <span className="text-sm text-slate-500">总时长 {plan.total_minutes} 分钟</span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{plan.summary}</p>
          <ul className="mt-4 space-y-2">
            {plan.tasks.map((task, index) => (
              <li
                key={`${task.title}-${index}`}
                className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium">{task.title}</div>
                  {task.description && (
                    <div className="mt-0.5 text-xs text-slate-500">{task.description}</div>
                  )}
                </div>
                <span className="shrink-0 text-xs text-slate-500">{task.minutes} 分钟</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={accepting || acceptedTasks !== null}
              onClick={() => void accept()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {acceptedTasks ? (
                <span className="inline-flex items-center gap-1">
                  已加入今日任务 <Icon name="check" size={14} />
                </span>
              ) : accepting ? (
                '保存中…'
              ) : (
                '加入今日任务'
              )}
            </button>
            {acceptedTasks && (
              <Link to="/dashboard" className="text-sm text-sky-600 underline">
                去仪表盘查看今日任务 →
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
