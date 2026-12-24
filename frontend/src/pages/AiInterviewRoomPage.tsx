import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { apiGet, apiPost } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { AiEvaluation, AiInterviewState } from '../types'

const CATEGORY_LABELS: Record<string, string> = {
  resume_project: '简历项目',
  technical: '技术原理',
  jd_requirements: 'JD 要求',
  system_design: '系统设计',
  behavioral: '行为与协作',
  company_motivation: '动机与文化',
  general: '综合',
}

const CATEGORY_STYLES: Record<string, string> = {
  resume_project: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  technical: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  jd_requirements: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  system_design: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  behavioral: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
  company_motivation: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  general: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400'
  if (score >= 60) return 'text-amber-600 dark:text-amber-400'
  return 'text-rose-600 dark:text-rose-400'
}

function EvaluationPanel({ evaluation }: { evaluation: AiEvaluation }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon name="bot" size={17} className="text-violet-500" />
          AI 考官上一轮点评
        </div>
        <span className={`text-2xl font-extrabold tabular-nums ${scoreTone(evaluation.score)}`}>
          {Math.round(evaluation.score)}
          <span className="text-xs font-medium text-slate-400"> / 100</span>
        </span>
      </div>

      {Object.keys(evaluation.dimensions).length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {Object.entries(evaluation.dimensions).map(([dimension, value]) => (
            <div key={dimension} className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/50">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">{dimension}</span>
                <span className="font-semibold tabular-nums">{value}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full ${
                    value >= 80 ? 'bg-emerald-500' : value >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-50/50 p-3 dark:bg-emerald-950/20">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">做得好的地方</div>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {evaluation.strengths.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-amber-50/50 p-3 dark:bg-amber-950/20">
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">可以改进</div>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {evaluation.improvements.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
        </div>
      </div>
      {evaluation.next_advice && (
        <p className="mt-3 rounded-xl bg-sky-50/60 p-3 text-xs leading-relaxed text-slate-600 dark:bg-sky-950/20 dark:text-slate-300">
          <span className="font-semibold">考官建议：</span>
          {evaluation.next_advice}
        </p>
      )}
    </section>
  )
}

export function AiInterviewRoomPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [answer, setAnswer] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const runQuery = useQuery<AiInterviewState>({
    queryKey: ['ai-interview', sessionId],
    queryFn: () => apiGet(`/api/ai-interviews/${encodeURIComponent(sessionId)}`),
    enabled: Boolean(sessionId),
    refetchOnWindowFocus: false,
  })
  const run = runQuery.data

  const answerMutation = useMutation({
    mutationFn: (text: string) =>
      apiPost<AiInterviewState>(
        `/api/ai-interviews/${encodeURIComponent(sessionId)}/answers`,
        { answer: text },
      ),
    onSuccess: (state) => {
      queryClient.setQueryData(['ai-interview', sessionId], state)
      setAnswer('')
      setSubmitError(null)
      if (state.status === 'completed') {
        navigate(`/interview/ai/${sessionId}/report`)
      }
    },
  })
  const abandonMutation = useMutation({
    mutationFn: () =>
      apiPost(`/api/ai-interviews/${encodeURIComponent(sessionId)}/abandon`),
    onSuccess: () => {
      navigate('/interview/ai')
    },
  })

  const pending = run?.pending_question ?? null

  if (runQuery.isLoading) {
    return <div className="p-8 text-sm text-slate-500">正在进入 AI 面试考场…</div>
  }
  if (runQuery.error || !run) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载 AI 面试：{runQuery.error instanceof Error ? runQuery.error.message : '未知错误'}
        </div>
        <Link to="/interview/ai" className="text-sky-600 underline">
          ← 返回 AI 面试准备
        </Link>
      </div>
    )
  }
  if (run.status === 'completed') {
    return <Navigate to={`/interview/ai/${sessionId}/report`} replace />
  }
  if (run.status === 'abandoned') {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-slate-600 dark:text-slate-300">本场 AI 面试已放弃。</div>
        <Link to="/interview/ai" className="text-sky-600 underline">
          ← 返回 AI 面试准备
        </Link>
      </div>
    )
  }
  if (!pending) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-slate-600 dark:text-slate-300">当前没有待回答问题，请刷新页面或重新开始。</div>
        <Link to="/interview/ai" className="text-sky-600 underline">
          ← 返回 AI 面试准备
        </Link>
      </div>
    )
  }

  const progressPercent = Math.round(
    ((run.current_main_index + (pending.kind === 'follow_up' ? 0.5 : 0)) /
      Math.max(1, run.total_questions)) *
      100,
  )

  const handleSubmit = async () => {
    const text = answer.trim()
    if (!text) {
      setSubmitError('请先写下你的回答，再提交给 AI 考官')
      return
    }
    setSubmitError(null)
    try {
      await answerMutation.mutateAsync(text)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : '提交回答失败')
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/interview/ai" className="text-slate-500 hover:text-sky-600">
          ← 退出准备页 / AI 面试
        </Link>
        <button
          type="button"
          disabled={abandonMutation.isPending}
          onClick={() => {
            if (window.confirm('确定放弃本场 AI 面试吗？本场不会生成完整报告。')) {
              abandonMutation.mutate()
            }
          }}
          className="text-xs text-slate-400 hover:text-rose-600 disabled:opacity-50"
        >
          {abandonMutation.isPending ? '正在放弃…' : '放弃本场面试'}
        </button>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
              AI INTERVIEWER
            </div>
            <h1 className="mt-1 text-xl font-bold">
              {run.company ? `${run.company} · ` : ''}
              {run.role}
            </h1>
            <div className="mt-1 text-xs text-slate-500">
              主问题 {Math.min(run.current_main_index + 1, run.total_questions)} / {run.total_questions}
              {' · '}已答 {run.turns_count} 轮
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300">
            <Icon name="bot" size={15} />
            大模型考官进行中
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-500 transition-all"
            style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
          />
        </div>
      </header>

      {run.last_evaluation && <EvaluationPanel evaluation={run.last_evaluation} />}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {pending.kind === 'follow_up' ? (
            <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-medium text-violet-700 dark:bg-violet-950 dark:text-violet-300">
              AI 考官追问
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              <Icon name="chat" size={12} />
              第 {pending.main_index + 1} 题 · 主问题
            </span>
          )}
          <span className={`rounded-full px-2 py-0.5 font-medium ${CATEGORY_STYLES[pending.category] ?? CATEGORY_STYLES.general}`}>
            {CATEGORY_LABELS[pending.category] ?? pending.category}
          </span>
          <span className="inline-flex items-center gap-0.5 text-amber-500">
            {[1, 2, 3, 4, 5].map((index) => (
              <Icon
                key={index}
                name={index <= pending.difficulty ? 'star-filled' : 'star'}
                size={11}
              />
            ))}
          </span>
        </div>

        <div className="mt-3 text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
          <Markdown>{pending.prompt}</Markdown>
        </div>

        <div className="mt-5">
          <label htmlFor="ai-answer" className="text-xs font-medium text-slate-500">
            你的回答（可先用“结论 → 依据 → 例子 → 边界”组织思路）
          </label>
          <textarea
            id="ai-answer"
            aria-label="我的回答"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={8}
            placeholder="在这里输入你的回答；AI 考官会即时评分并决定是否追问或进入下一题…"
            className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-relaxed outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:border-violet-700 dark:focus:ring-violet-950"
          />
          {(submitError || answerMutation.error) && (
            <div role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              {submitError || (answerMutation.error instanceof Error ? answerMutation.error.message : '提交失败')}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {pending.kind === 'follow_up'
                ? '回答追问后将进入下一道主问题。'
                : '回答后 AI 考官可能追问 1 次，再进入下一道主问题。'}
            </span>
            <button
              type="button"
              disabled={answerMutation.isPending || !answer.trim()}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {answerMutation.isPending ? 'AI 考官正在评分…' : '提交回答'}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
