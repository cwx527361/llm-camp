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
      <section className="tutor-card">
        <div className="tutor-card-head">
          <div>
            <h2 className="tutor-card-title">今日 20 分钟学习计划</h2>
            <p className="tutor-card-desc">
              AI 会基于你的到期复习数、薄弱标签和下一单元，安排一份不超过 20 分钟的本地学习任务。
            </p>
          </div>
          <span className="tutor-pill">
            <span className="tutor-pill-dot is-brand" />
            学习建议
          </span>
        </div>
        <div className="tutor-actions mt-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => void generate()}
            className="tutor-btn tutor-btn-primary"
          >
            {loading ? '生成中…（本地模型可能需要一些时间）' : '生成今日计划'}
          </button>
          <span className="tutor-note">AI 生成 · 请核对</span>
        </div>
        {error && (
          <div className="tutor-alert tutor-alert-danger mt-3" role="alert">
            {error}
          </div>
        )}
      </section>

      {plan && (
        <section className="tutor-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="tutor-card-title">计划 · {plan.date}</h3>
            <span className="tutor-pill">总时长 {plan.total_minutes} 分钟</span>
          </div>
          <p className="tutor-card-desc mt-2">{plan.summary}</p>
          <ul className="mt-4 space-y-2">
            {plan.tasks.map((task, index) => (
              <li key={`${task.title}-${index}`} className="tutor-task-row">
                <span className="tutor-task-index">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[var(--tutor-fg-strong)]">
                    {task.title}
                  </div>
                  {task.description && (
                    <div className="mt-0.5 text-xs leading-relaxed text-[var(--tutor-muted)]">
                      {task.description}
                    </div>
                  )}
                </div>
                <span className="tutor-note shrink-0">{task.minutes} 分钟</span>
              </li>
            ))}
          </ul>
          <div className="tutor-actions mt-4">
            <button
              type="button"
              disabled={accepting || acceptedTasks !== null}
              onClick={() => void accept()}
              className={`tutor-btn ${acceptedTasks ? 'tutor-btn-secondary' : 'tutor-btn-primary'}`}
            >
              {acceptedTasks ? (
                <>
                  已加入今日任务 <Icon name="check" size={14} />
                </>
              ) : accepting ? (
                '保存中…'
              ) : (
                '加入今日任务'
              )}
            </button>
            {acceptedTasks && (
              <Link to="/dashboard" className="tutor-link">
                去仪表盘查看今日任务 →
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
