import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiPost, formatDate } from '../../api'
import type { TutorDraft, UnitSummary } from '../../types'
import { TYPE_LABELS } from '../../types'

export function GeneratePanel({
  units,
  onOpenDrafts,
}: {
  units: UnitSummary[]
  onOpenDrafts: () => void
}) {
  const queryClient = useQueryClient()
  const [unitId, setUnitId] = useState('')
  const [count, setCount] = useState(5)
  const [difficulty, setDifficulty] = useState(3)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<TutorDraft[]>([])
  const effectiveUnitId = unitId || units[0]?.id || ''

  async function generate() {
    if (!effectiveUnitId) return
    setLoading(true)
    setError(null)
    try {
      const result = await apiPost<{ drafts: TutorDraft[]; notice: string }>(
        '/api/tutor/generate-questions',
        { unit_id: effectiveUnitId, n: count, difficulty },
      )
      setDrafts(result.drafts)
      void queryClient.invalidateQueries({ queryKey: ['tutor-drafts'] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '生成失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="tutor-card">
        <div className="tutor-card-head">
          <div>
            <h2 className="tutor-card-title">生成变式题</h2>
            <p className="tutor-card-desc">
              AI 会基于所选单元与已有题目生成变式题，结果先进入草稿箱，需要你核对后才进入题库草稿。
            </p>
          </div>
          <span className="tutor-pill">
            <span className="tutor-pill-dot is-brand" />
            AI 出题
          </span>
        </div>
        <div className="tutor-form-grid mt-4">
          <label className="tutor-field">
            <span className="tutor-label">单元</span>
            <select
              aria-label="出题单元"
              value={effectiveUnitId}
              onChange={(event) => setUnitId(event.target.value)}
              className="tutor-input"
            >
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </select>
          </label>
          <label className="tutor-field">
            <span className="tutor-label">题目数量</span>
            <input
              type="number"
              min={1}
              max={10}
              aria-label="题目数量"
              value={count}
              onChange={(event) =>
                setCount(Math.min(10, Math.max(1, Number(event.target.value) || 1)))
              }
              className="tutor-input"
            />
          </label>
          <label className="tutor-field">
            <span className="tutor-label">难度（1-5）</span>
            <select
              aria-label="难度"
              value={difficulty}
              onChange={(event) => setDifficulty(Number(event.target.value))}
              className="tutor-input"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="tutor-actions mt-4">
          <button
            type="button"
            disabled={loading || !effectiveUnitId}
            onClick={() => void generate()}
            className="tutor-btn tutor-btn-primary"
          >
            {loading ? '生成中…（本地模型可能需要一些时间）' : '生成变式题'}
          </button>
          <span className="tutor-note">AI 生成 · 请核对，不会直接写入 verified 题库</span>
        </div>
        {error && (
          <div className="tutor-alert tutor-alert-danger mt-3" role="alert">
            {error}
          </div>
        )}
      </section>

      {drafts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="tutor-section-title">本次生成的草稿（{drafts.length}）</h3>
            <button
              type="button"
              onClick={onOpenDrafts}
              className="tutor-btn tutor-btn-secondary tutor-btn-sm"
            >
              去草稿箱审核 →
            </button>
          </div>
          {drafts.map((draft) => (
            <article key={draft.id} className="tutor-card tutor-card-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tutor-chip">
                  {TYPE_LABELS[draft.payload.type] ?? draft.payload.type}
                </span>
                <span className="tutor-chip">难度 {draft.payload.difficulty}</span>
                <span className="tutor-note">{formatDate(draft.created_at)}</span>
                <span className="tutor-notice ml-auto">{draft.notice}</span>
              </div>
              <p className="tutor-draft-stem mt-3">{draft.payload.stem_md}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
