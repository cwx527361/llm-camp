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
      <section className="tutor-card">
        <div className="tutor-card-head">
          <div>
            <h2 className="tutor-card-title">口述批改</h2>
            <p className="tutor-card-desc">
              输入你的口述文字稿，AI 会对照标准要点与 rubric 分维度评分；结果仅供参考，仍可保留自己的自评。
            </p>
          </div>
          <span className="tutor-pill">
            <span className="tutor-pill-dot is-brand" />
            rubric 评分
          </span>
        </div>
        <label className="tutor-field mt-4">
          <span className="tutor-label">选择口述题</span>
          <select
            aria-label="口述题"
            value={effectiveId}
            onChange={(event) => setQuestionId(event.target.value)}
            className="tutor-input"
          >
            {questions.map((question) => (
              <option key={question.id} value={question.id}>
                {question.unit_id} · {question.stem_md.replace(/[*_`#$]/g, '').slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
        {current && (
          <div className="tutor-question-box mt-3">
            <Markdown className="tutor-markdown">{current.stem_md}</Markdown>
          </div>
        )}
        <label className="tutor-field mt-3">
          <span className="tutor-label">你的回答</span>
          <textarea
            aria-label="口述回答"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={5}
            placeholder="用自己的话讲清楚这个问题…"
            className="tutor-input tutor-textarea"
          />
        </label>
        <div className="tutor-actions mt-3">
          <button
            type="button"
            disabled={loading || !answer.trim() || !effectiveId}
            onClick={() => void grade()}
            className="tutor-btn tutor-btn-primary"
          >
            {loading ? '批改中…（本地模型可能需要一些时间）' : 'AI 批改'}
          </button>
          <span className="tutor-note">AI 生成 · 请核对</span>
        </div>
        {error && (
          <div className="tutor-alert tutor-alert-danger mt-3" role="alert">
            {error}
          </div>
        )}
      </section>

      {result && (
        <section className="tutor-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="tutor-card-title">
                总分 {result.total_score} / {result.max_score}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`tutor-chip ${
                  result.passed ? 'tutor-chip-success' : 'tutor-chip-amber'
                }`}
              >
                {result.passed ? '通过' : '建议再练'}
              </span>
              <span className="tutor-notice">{result.notice}</span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {result.dimensions.map((dimension) => (
              <div key={dimension.dimension} className="tutor-dim-card">
                <div className="flex justify-between gap-2 text-[12.5px] font-medium">
                  <span>{dimension.dimension}</span>
                  <span className="tutor-mono">
                    {dimension.score}/{dimension.max_score}
                  </span>
                </div>
                <div className="tutor-progress mt-2">
                  <div
                    className="tutor-progress-bar"
                    style={{
                      width: `${Math.min(100, (dimension.score / dimension.max_score) * 100)}%`,
                    }}
                  />
                </div>
                {dimension.comment && (
                  <p className="mt-2 text-xs leading-relaxed text-[var(--tutor-muted)]">
                    {dimension.comment}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <div className="tutor-points-title is-hit">命中的要点</div>
              <ul className="tutor-points-list">
                {result.hit_points.length ? (
                  result.hit_points.map((point) => <li key={point}>{point}</li>)
                ) : (
                  <li className="tutor-points-empty">暂无</li>
                )}
              </ul>
            </div>
            <div>
              <div className="tutor-points-title is-miss">缺失的要点</div>
              <ul className="tutor-points-list">
                {result.missing_points.length ? (
                  result.missing_points.map((point) => <li key={point}>{point}</li>)
                ) : (
                  <li className="tutor-points-empty">暂无</li>
                )}
              </ul>
            </div>
          </div>

          {result.improved_answer && (
            <div className="tutor-inset mt-4">
              <div className="tutor-inset-title">改进后的参考答案</div>
              <div className="mt-1">
                <Markdown className="tutor-markdown">{result.improved_answer}</Markdown>
              </div>
            </div>
          )}

          {result.follow_up_questions.length > 0 && (
            <div className="mt-4">
              <div className="tutor-points-title">可能被追问</div>
              <ul className="tutor-points-list">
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
