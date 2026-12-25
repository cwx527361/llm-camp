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
  draft: 'tutor-chip tutor-chip-amber',
  accepted: 'tutor-chip tutor-chip-success',
  discarded: 'tutor-chip tutor-chip-muted',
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

  if (isLoading) return <div className="tutor-empty-panel">正在加载草稿箱…</div>
  if (queryError || !data) {
    return (
      <div className="tutor-alert tutor-alert-danger">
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="tutor-card-title">AI 题目草稿箱</h2>
          <p className="tutor-card-desc">
            AI 生成 · 请核对。草稿不会直接进入 verified 题库；采纳后以 draft 状态进入题库。
          </p>
        </div>
        <div className="tutor-segmented" role="group" aria-label="草稿状态筛选">
          {[
            ['draft', '待审核'],
            ['accepted', '已采纳'],
            ['discarded', '已丢弃'],
            ['all', '全部'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className="tutor-seg-btn"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="tutor-alert tutor-alert-danger" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="tutor-alert tutor-alert-success" role="status">
          {message}
        </div>
      )}

      {drafts.length === 0 ? (
        <div className="tutor-empty-panel">
          {filter === 'draft'
            ? '没有待审核草稿。去「出题」让 AI 生成一组变式题吧。'
            : '这个筛选条件下没有草稿。'}
        </div>
      ) : (
        drafts.map((draft) => {
          const payload = draft.payload
          const editing = editingId === draft.id
          return (
            <section key={draft.id} className="tutor-card tutor-card-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tutor-chip">
                  {TYPE_LABELS[payload.type] ?? payload.type}
                </span>
                <span className="tutor-chip">难度 {payload.difficulty}/5</span>
                <span className="tutor-note">单元 {draft.unit_id}</span>
                <span className="tutor-note">{formatDate(draft.created_at)}</span>
                <span className={STATUS_STYLE[draft.status] ?? STATUS_STYLE.draft}>
                  {STATUS_LABELS[draft.status] ?? draft.status}
                </span>
                <span className="tutor-notice ml-auto">{draft.notice}</span>
              </div>

              {editing ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    aria-label="草稿 JSON"
                    value={editText}
                    onChange={(event) => setEditText(event.target.value)}
                    rows={16}
                    className="tutor-input tutor-codearea"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === draft.id}
                      onClick={() => void saveEdit(draft.id)}
                      className="tutor-btn tutor-btn-primary tutor-btn-sm"
                    >
                      {busyId === draft.id ? '保存中…' : '保存草稿'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="tutor-btn tutor-btn-secondary tutor-btn-sm"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 text-[13px]">
                  <Markdown className="tutor-markdown">{payload.stem_md}</Markdown>
                  {payload.options && payload.options.length > 0 && (
                    <ol className="tutor-options-list">
                      {payload.options.map((option, index) => (
                        <li key={index}>{option}</li>
                      ))}
                    </ol>
                  )}
                  {payload.template && (
                    <div className="tutor-inset tutor-mono text-xs">模板：{payload.template}</div>
                  )}
                  {answerPreview(payload) && (
                    <div className="tutor-note">答案：{answerPreview(payload)}</div>
                  )}
                  {payload.answers && payload.answers.length > 0 && (
                    <div className="tutor-note">填空答案：{payload.answers.join(' / ')}</div>
                  )}
                  {payload.key_points && payload.key_points.length > 0 && (
                    <div className="tutor-note">要点：{payload.key_points.join('；')}</div>
                  )}
                  {payload.explanation_md && (
                    <div className="tutor-inset">
                      <Markdown className="tutor-markdown">{payload.explanation_md}</Markdown>
                    </div>
                  )}
                  {payload.tags && payload.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {payload.tags.map((tag) => (
                        <span key={tag} className="tutor-chip">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {draft.question_id && (
                    <div className="tutor-note text-[var(--tutor-success)]">
                      已采纳为题目：{draft.question_id}
                    </div>
                  )}
                </div>
              )}

              {draft.status === 'draft' && !editing && (
                <div className="tutor-actions mt-4">
                  <button
                    type="button"
                    onClick={() => startEdit(draft)}
                    className="tutor-btn tutor-btn-secondary tutor-btn-sm"
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    disabled={busyId === draft.id}
                    onClick={() => void accept(draft.id)}
                    className="tutor-btn tutor-btn-primary tutor-btn-sm"
                  >
                    {busyId === draft.id ? '处理中…' : '采纳为题库草稿'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === draft.id}
                    onClick={() => void discard(draft.id)}
                    className="tutor-btn tutor-btn-danger tutor-btn-sm"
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
