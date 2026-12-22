import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet, apiPost, apiSend, formatDate } from '../../api'
import type { GeneratedQuestionPayload, TutorDraft } from '../../types'
import { TYPE_LABELS } from '../../types'
import { Markdown } from '../Markdown'

const STATUS_LABELS: Record<string, string> = {
  draft: '待审核',
  accepted: '已采纳',
  discarded: '已丢弃',
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  accepted: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  discarded: 'bg-slate-100 text-slate-500 dark:bg-slate-800',
}

function answerPreview(payload: GeneratedQuestionPayload): string {
  if (payload.answer === null || payload.answer === undefined) return ''
  if (Array.isArray(payload.answer)) return payload.answer.join('')
  return String(payload.answer)
}

export function DraftsPanel() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('draft')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const { data, isLoading, error: queryError } = useQuery<{
    items: TutorDraft[]
    total: number
  }>({
    queryKey: ['tutor-drafts'],
    queryFn: () => apiGet('/api/tutor/drafts'),
  })

  if (isLoading) return <div className="p-4 text-sm text-slate-500">正在加载草稿箱…</div>
  if (queryError || !data) {
    return (
      <div className="p-4 text-sm text-red-600 dark:text-red-400">
        加载失败：{queryError instanceof Error ? queryError.message : '未知错误'}
      </div>
    )
  }

  const drafts = data.items.filter((draft) => filter === 'all' || draft.status === filter)

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tutor-drafts'] })
  }

  function startEdit(draft: TutorDraft) {
    setEditingId(draft.id)
    setEditText(JSON.stringify(draft.payload, null, 2))
    setError(null)
    setMessage(null)
  }

  async function saveEdit(draftId: string) {
    setBusyId(draftId)
    setError(null)
    setMessage(null)
    try {
      const parsed: unknown = JSON.parse(editText)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('payload 必须是 JSON 对象')
      }
      await apiSend(`/api/tutor/drafts/${encodeURIComponent(draftId)}`, 'PATCH', {
        payload: parsed,
      })
      setEditingId(null)
      setMessage('草稿已保存')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '保存失败')
    } finally {
      setBusyId(null)
    }
  }

  async function accept(draftId: string) {
    setBusyId(draftId)
    setError(null)
    setMessage(null)
    try {
      const result = await apiPost<{ question_id: string }>(
        `/api/tutor/drafts/${encodeURIComponent(draftId)}/accept`,
      )
      setMessage(`已采纳为题库草稿：${result.question_id}`)
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '采纳失败')
    } finally {
      setBusyId(null)
    }
  }

  async function discard(draftId: string) {
    setBusyId(draftId)
    setError(null)
    setMessage(null)
    try {
      await apiPost(`/api/tutor/drafts/${encodeURIComponent(draftId)}/discard`)
      setMessage('草稿已丢弃')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '丢弃失败')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">AI 题目草稿箱</h2>
          <p className="mt-1 text-sm text-slate-500">
            AI 生成 · 请核对。草稿不会直接进入 verified 题库；采纳后以 draft 状态进入题库。
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-800">
          {[
            ['draft', '待审核'],
            ['accepted', '已采纳'],
            ['discarded', '已丢弃'],
            ['all', '全部'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded px-2.5 py-1 ${
                filter === value
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {message}
        </div>
      )}

      {drafts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
          {filter === 'draft'
            ? '没有待审核草稿。去「出题」让 AI 生成一组变式题吧。'
            : '这个筛选条件下没有草稿。'}
        </div>
      ) : (
        drafts.map((draft) => {
          const payload = draft.payload
          const editing = editingId === draft.id
          return (
            <section
              key={draft.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {TYPE_LABELS[payload.type] ?? payload.type}
                </span>
                <span>难度 {payload.difficulty}/5</span>
                <span>单元 {draft.unit_id}</span>
                <span>{formatDate(draft.created_at)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 ${STATUS_STYLE[draft.status] ?? STATUS_STYLE.draft}`}
                >
                  {STATUS_LABELS[draft.status] ?? draft.status}
                </span>
                <span className="ml-auto text-amber-600">{draft.notice}</span>
              </div>

              {editing ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    aria-label="草稿 JSON"
                    value={editText}
                    onChange={(event) => setEditText(event.target.value)}
                    rows={16}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === draft.id}
                      onClick={() => void saveEdit(draft.id)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                    >
                      {busyId === draft.id ? '保存中…' : '保存草稿'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 text-sm">
                  <Markdown>{payload.stem_md}</Markdown>
                  {payload.options && payload.options.length > 0 && (
                    <ol className="list-inside list-decimal space-y-0.5 text-slate-600 dark:text-slate-300">
                      {payload.options.map((option, index) => (
                        <li key={index}>{option}</li>
                      ))}
                    </ol>
                  )}
                  {payload.template && (
                    <div className="rounded bg-slate-50 px-2 py-1 font-mono text-xs dark:bg-slate-800">
                      模板：{payload.template}
                    </div>
                  )}
                  {answerPreview(payload) && (
                    <div className="text-xs text-slate-500">答案：{answerPreview(payload)}</div>
                  )}
                  {payload.answers && payload.answers.length > 0 && (
                    <div className="text-xs text-slate-500">填空答案：{payload.answers.join(' / ')}</div>
                  )}
                  {payload.key_points && payload.key_points.length > 0 && (
                    <div className="text-xs text-slate-500">
                      要点：{payload.key_points.join('；')}
                    </div>
                  )}
                  {payload.explanation_md && (
                    <div className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/50">
                      <Markdown>{payload.explanation_md}</Markdown>
                    </div>
                  )}
                  {payload.tags && payload.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[11px] text-slate-500">
                      {payload.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {draft.question_id && (
                    <div className="text-xs text-emerald-700 dark:text-emerald-300">
                      已采纳为题目：{draft.question_id}
                    </div>
                  )}
                </div>
              )}

              {draft.status === 'draft' && !editing && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(draft)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    disabled={busyId === draft.id}
                    onClick={() => void accept(draft.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {busyId === draft.id ? '处理中…' : '采纳为题库草稿'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === draft.id}
                    onClick={() => void discard(draft.id)}
                    className="rounded-lg border border-red-300 px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
                  >
                    丢弃
                  </button>
                </div>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}
