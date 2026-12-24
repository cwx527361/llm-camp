import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiDelete, apiGet, apiPost, apiPut, formatDate } from '../api'
import {
  AICompanionPanel,
  type AICompanionPanelHandle,
} from '../components/companion/AICompanionPanel'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import { QuestionPractice } from '../components/QuestionPractice'
import type { QuestionsResponse, UnitDetail } from '../types'
import { TRACK_LABELS } from '../types'

function UnitNotes({ slug, initialNote }: { slug: string; initialNote: string }) {
  const queryClient = useQueryClient()
  const [note, setNote] = useState(initialNote)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const lastSaved = useRef(initialNote)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (note === lastSaved.current) return
    setStatus('saving')
    timer.current = window.setTimeout(() => {
      apiPut(`/api/units/${encodeURIComponent(slug)}/note`, { note_md: note })
        .then(() => {
          lastSaved.current = note
          setStatus('saved')
          void queryClient.invalidateQueries({ queryKey: ['unit', slug] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        })
        .catch(() => setStatus('error'))
    }, 700)
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [note, slug, queryClient])

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">学习笔记</h2>
        <span className="text-xs text-slate-500">
          {status === 'saving' && '保存中…'}
          {status === 'saved' && '已自动保存'}
          {status === 'error' && <span className="text-red-600">保存失败，请重试</span>}
          {status === 'idle' && '输入后自动保存（Markdown）'}
        </span>
      </div>
      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={6}
        placeholder="记录你的理解、推导要点、面试话术…"
        className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
      />
    </section>
  )
}

export function UnitPage() {
  const { slug = '' } = useParams()
  const queryClient = useQueryClient()
  const companionRef = useRef<AICompanionPanelHandle>(null)
  const [confidence, setConfidence] = useState<number | null>(null)
  const handleAskSection = useCallback((heading: string) => {
    companionRef.current?.explain(heading)
  }, [])

  const { data: unit, isLoading, error } = useQuery<UnitDetail>({
    queryKey: ['unit', slug],
    queryFn: () => apiGet(`/api/units/${encodeURIComponent(slug)}`),
    enabled: Boolean(slug),
  })

  const { data: questionsData } = useQuery<QuestionsResponse>({
    queryKey: ['questions', unit?.id],
    queryFn: () => apiGet(`/api/questions?unit_id=${encodeURIComponent(unit?.id ?? '')}`),
    enabled: Boolean(unit?.id),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['unit', slug] })
    void queryClient.invalidateQueries({ queryKey: ['roadmap'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const completeMutation = useMutation({
    mutationFn: (value: number) =>
      apiPost(`/api/units/${encodeURIComponent(slug)}/complete`, {
        confidence: value,
      }),
    onSuccess: invalidate,
  })

  const undoMutation = useMutation({
    mutationFn: () => apiDelete(`/api/units/${encodeURIComponent(slug)}/complete`),
    onSuccess: invalidate,
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载单元…</div>
  if (error || !unit) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载单元：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <Link to="/roadmap" className="text-sky-600 underline">
          ← 返回学习路线
        </Link>
      </div>
    )
  }

  const isDone = unit.progress.status === 'done'
  const effectiveConfidence = confidence ?? unit.progress.confidence ?? 4
  const stateLabel =
    unit.state === 'done' ? '已完成' : unit.state === 'locked' ? '待解锁' : '可学习'

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/roadmap" className="text-slate-500 hover:text-sky-600">
          ← 学习路线
        </Link>
        <a
          href="#ai-companion"
          className="rounded-full border border-sky-300 px-3 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950"
        >
          <span className="inline-flex items-center gap-1">
            <Icon name="sparkles" size={14} />
            和 AI 一起学这一章
          </span>
        </a>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {TRACK_LABELS[unit.track] ?? unit.track}
          </span>
          <span>Stage {unit.stage}</span>
          <span>约 {unit.est_minutes} 分钟</span>
          <span>难度 {unit.difficulty}/5</span>
          <span>面试相关度 {unit.exam_relevance}/5</span>
          <span
            className={`rounded-full px-2 py-0.5 font-medium ${
              isDone
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                : unit.state === 'locked'
                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
            }`}
          >
            {stateLabel}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold">{unit.title}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{unit.summary}</p>

        {unit.state === 'locked' && (
          <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            这个单元还有前置单元未完成，当前可以预览，但建议先按学习路线顺序学习。
          </div>
        )}

        {unit.objectives.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-semibold">学完你应该能</div>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
              {unit.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          {isDone ? (
            <>
              <span className="text-sm text-emerald-700 dark:text-emerald-300">
                已完成{unit.progress.completed_at ? ` · ${formatDate(unit.progress.completed_at)}` : ''}
                {unit.progress.confidence ? ` · 信心 ${unit.progress.confidence}/5` : ''}
              </span>
              <button
                type="button"
                disabled={undoMutation.isPending}
                onClick={() => undoMutation.mutate()}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {undoMutation.isPending ? '撤销中…' : '撤销完成'}
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500">完成信心</span>
                <div className="flex overflow-hidden rounded-lg border border-slate-300 text-xs dark:border-slate-700">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setConfidence(value)}
                      className={`px-2.5 py-1 ${
                        effectiveConfidence === value
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                disabled={completeMutation.isPending}
                onClick={() => completeMutation.mutate(effectiveConfidence)}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {completeMutation.isPending ? '保存中…' : '标记完成'}
              </button>
            </>
          )}
          <div className="ml-auto flex flex-wrap gap-1.5 text-[11px] text-slate-500">
            {unit.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                #{tag}
              </span>
            ))}
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <aside
          id="ai-companion"
          className="order-1 scroll-mt-20 xl:order-2 xl:sticky xl:top-20 xl:self-start"
        >
          <AICompanionPanel ref={companionRef} unit={unit} />
        </aside>

        <div className="order-2 min-w-0 space-y-5 xl:order-1">
          <article className="rounded-xl border border-slate-200 bg-white p-6 lg:p-8 dark:border-slate-800 dark:bg-slate-900">
            <Markdown onAskSection={handleAskSection}>{unit.content_md}</Markdown>
          </article>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">随堂测验</h2>
              <span className="text-sm text-slate-500">{unit.question_count} 道题</span>
            </div>
            {questionsData ? (
              <QuestionPractice questions={questionsData.items} />
            ) : (
              <div className="text-sm text-slate-500">正在加载题目…</div>
            )}
          </section>

          <UnitNotes key={unit.slug} slug={unit.slug} initialNote={unit.progress.note_md} />

          {(unit.related_frontier?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">相关前沿</h2>
                <Link to="/frontier" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  打开前沿雷达 →
                </Link>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                把当前单元放回 2026 技术图景：下面条目已按面试相关度排序，可点击查看面试问法与来源。
              </p>
              <ul className="mt-3 space-y-2">
                {unit.related_frontier?.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      to={`/frontier?entry=${encodeURIComponent(entry.id)}`}
                      className="block rounded-xl border border-slate-100 p-3 transition hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-800 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/20"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium">{entry.title}</span>
                        <span className="font-mono text-[10px] text-slate-400">{entry.date}</span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                        {entry.interview_angle}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {entry.category_name}
                        </span>
                        <span>面试相关度 {entry.interview_relevance}/5</span>
                        {entry.read && <span className="text-emerald-600 dark:text-emerald-400">已读</span>}
                        {entry.saved && <span className="text-violet-600 dark:text-violet-400">已收藏</span>}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold">来源与许可</h2>
            <p className="mt-1 text-xs text-slate-500">本单元内容许可：{unit.license}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {unit.source_urls.map((url) => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-sky-600 underline"
                  >
                    {url}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
