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
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">生成变式题</h2>
        <p className="mt-1 text-sm text-slate-500">
          AI 会基于所选单元与已有题目生成变式题，结果先进入草稿箱，需要你核对后才进入题库草稿。
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="block text-sm md:col-span-1">
            <span className="text-xs text-slate-500">单元</span>
            <select
              aria-label="出题单元"
              value={effectiveUnitId}
              onChange={(event) => setUnitId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            >
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-xs text-slate-500">题目数量</span>
            <input
              type="number"
              min={1}
              max={10}
              aria-label="题目数量"
              value={count}
              onChange={(event) =>
                setCount(Math.min(10, Math.max(1, Number(event.target.value) || 1)))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="block text-sm">
            <span className="text-xs text-slate-500">难度（1-5）</span>
            <select
              aria-label="难度"
              value={difficulty}
              onChange={(event) => setDifficulty(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loading || !effectiveUnitId}
            onClick={() => void generate()}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {loading ? '生成中…（本地模型可能需要一些时间）' : '生成变式题'}
          </button>
          <span className="text-xs text-slate-500">AI 生成 · 请核对，不会直接写入 verified 题库</span>
        </div>
        {error && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </div>
        )}
      </section>

      {drafts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">本次生成的草稿（{drafts.length}）</h3>
            <button
              type="button"
              onClick={onOpenDrafts}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              去草稿箱审核 →
            </button>
          </div>
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                  {TYPE_LABELS[draft.payload.type] ?? draft.payload.type}
                </span>
                <span>难度 {draft.payload.difficulty}</span>
                <span>{formatDate(draft.created_at)}</span>
                <span className="ml-auto text-amber-600">{draft.notice}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap">{draft.payload.stem_md}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
