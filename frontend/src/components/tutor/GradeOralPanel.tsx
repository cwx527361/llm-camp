import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet, apiPost } from '../../api'
import type { OralGradeResult, QuestionsResponse } from '../../types'
import { Markdown } from '../Markdown'

export function GradeOralPanel() {
  const { data } = useQuery<QuestionsResponse>({
    queryKey: ['oral-questions'],
    queryFn: () => apiGet('/api/questions?type=oral'),
  })
  const questions = data?.items ?? []
  const [questionId, setQuestionId] = useState('')
  const [answer, setAnswer] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<OralGradeResult | null>(null)
  const effectiveId = questionId || questions[0]?.id || ''
  const current = questions.find((question) => question.id === effectiveId)

  async function grade() {
    if (!effectiveId || !answer.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const response = await apiPost<OralGradeResult>('/api/tutor/grade-oral', {
        question_id: effectiveId,
        answer: answer.trim(),
      })
      setResult(response)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '批改失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">口述批改</h2>
        <p className="mt-1 text-sm text-slate-500">
          输入你的口述文字稿，AI 会对照标准要点与 rubric 分维度评分；结果仅供参考，仍可保留自己的自评。
        </p>
        <label className="mt-4 block text-sm">
          <span className="text-xs text-slate-500">选择口述题</span>
          <select
            aria-label="口述题"
            value={effectiveId}
            onChange={(event) => setQuestionId(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {questions.map((question) => (
              <option key={question.id} value={question.id}>
                {question.unit_id} · {question.stem_md.replace(/[*_`#$]/g, '').slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
        {current && (
          <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
            <Markdown>{current.stem_md}</Markdown>
          </div>
        )}
        <label className="mt-3 block text-sm">
          <span className="text-xs text-slate-500">你的回答</span>
          <textarea
            aria-label="口述回答"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={5}
            placeholder="用自己的话讲清楚这个问题…"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loading || !answer.trim() || !effectiveId}
            onClick={() => void grade()}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {loading ? '批改中…（本地模型可能需要一些时间）' : 'AI 批改'}
          </button>
          <span className="text-xs text-slate-500">AI 生成 · 请核对</span>
        </div>
        {error && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </div>
        )}
      </section>

      {result && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">
              总分 {result.total_score} / {result.max_score}{' '}
              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs font-normal ${
                  result.passed
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                }`}
              >
                {result.passed ? '通过' : '建议再练'}
              </span>
            </h3>
            <span className="text-xs text-amber-600">{result.notice}</span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {result.dimensions.map((dimension) => (
              <div
                key={dimension.dimension}
                className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700"
              >
                <div className="flex justify-between font-medium">
                  <span>{dimension.dimension}</span>
                  <span>
                    {dimension.score}/{dimension.max_score}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-500"
                    style={{
                      width: `${Math.min(100, (dimension.score / dimension.max_score) * 100)}%`,
                    }}
                  />
                </div>
                {dimension.comment && (
                  <p className="mt-2 text-xs text-slate-500">{dimension.comment}</p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                命中的要点
              </div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                {result.hit_points.length ? (
                  result.hit_points.map((point) => <li key={point}>{point}</li>)
                ) : (
                  <li className="list-none text-slate-400">暂无</li>
                )}
              </ul>
            </div>
            <div>
              <div className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                缺失的要点
              </div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                {result.missing_points.length ? (
                  result.missing_points.map((point) => <li key={point}>{point}</li>)
                ) : (
                  <li className="list-none text-slate-400">暂无</li>
                )}
              </ul>
            </div>
          </div>

          {result.improved_answer && (
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/50">
              <div className="font-semibold">改进后的参考答案</div>
              <div className="mt-1">
                <Markdown>{result.improved_answer}</Markdown>
              </div>
            </div>
          )}

          {result.follow_up_questions.length > 0 && (
            <div className="mt-4">
              <div className="text-sm font-semibold">可能被追问</div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                {result.follow_up_questions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
