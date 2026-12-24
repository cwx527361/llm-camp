import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPost, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { DueReviewItem, DueReviewResponse, ReviewResponse } from '../types'
import { TYPE_LABELS } from '../types'

const RATINGS = [
  { value: 1, label: '重来', hint: '10 分钟后', style: 'bg-red-600 hover:bg-red-500' },
  { value: 2, label: '困难', hint: '较短间隔', style: 'bg-amber-600 hover:bg-amber-500' },
  { value: 3, label: '良好', hint: '按计划推进', style: 'bg-emerald-600 hover:bg-emerald-500' },
  { value: 4, label: '容易', hint: '拉长间隔', style: 'bg-sky-600 hover:bg-sky-500' },
]

function answerText(question: DueReviewItem['question']): string {
  if (question.type === 'single') {
    const letter = String(question.answer ?? '')
    return `${letter}. ${question.options?.[letter.charCodeAt(0) - 65] ?? ''}`
  }
  if (question.type === 'multi') {
    const letters = Array.isArray(question.answer) ? question.answer : []
    return letters
      .map((letter) => {
        const text = question.options?.[String(letter).charCodeAt(0) - 65]
        return text ? `${letter}. ${text}` : String(letter)
      })
      .join('；')
  }
  if (question.type === 'cloze') return (question.answers ?? []).join(' / ')
  return ''
}

function ReviewCard({
  item,
  onRated,
}: {
  item: DueReviewItem
  onRated: (result: ReviewResponse) => void
}) {
  const queryClient = useQueryClient()
  const startedAt = useRef(Date.now())
  const [revealed, setRevealed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { question, card } = item

  async function rate(rating: number) {
    setSubmitting(true)
    setError(null)
    try {
      const result = await apiPost<ReviewResponse>(
        `/api/review/${encodeURIComponent(question.id)}`,
        { rating, duration_ms: Math.min(Date.now() - startedAt.current, 86_400_000) },
      )
      onRated(result)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['review-due'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['mistakes'] }),
      ])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '提交评分失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {TYPE_LABELS[question.type] ?? question.type}
        </span>
        <span>卡片状态：{card.state}</span>
        <span>已复习 {card.reps} 次</span>
        <span>上次复习：{formatDate(card.last_review_at)}</span>
        {question.tags.map((tag) => (
          <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700">
            #{tag}
          </span>
        ))}
      </div>

      <div className="mt-4 text-base">
        <Markdown>{question.stem_md}</Markdown>
      </div>

      {(question.options ?? []).length > 0 && (
        <ol className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-300">
          {(question.options ?? []).map((option, index) => (
            <li key={option}>
              {String.fromCharCode(65 + index)}. {option}
            </li>
          ))}
        </ol>
      )}

      {!revealed ? (
        <div className="mt-6">
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-slate-100 dark:text-slate-900"
          >
            显示答案与要点
          </button>
          <p className="mt-2 text-xs text-slate-500">
            先在心里回忆答案，再显示，然后按真实掌握程度评分。
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
            {question.type === 'oral' ? (
              <div>
                <div className="font-semibold">参考要点</div>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {(question.key_points ?? []).map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div>
                <div className="font-semibold">答案</div>
                <div className="mt-1">{answerText(question)}</div>
              </div>
            )}
            {question.explanation_md && (
              <div className="mt-3">
                <Markdown>{question.explanation_md}</Markdown>
              </div>
            )}
            {question.source?.url && (
              <a
                href={question.source.url}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-xs text-sky-600 underline"
              >
                来源 · {question.source.license}
              </a>
            )}
          </div>

          <div>
            <div className="mb-2 text-sm font-medium">这次回忆得怎么样？</div>
            <div className="grid gap-2 sm:grid-cols-4">
              {RATINGS.map((rating) => (
                <button
                  key={rating.value}
                  type="button"
                  disabled={submitting}
                  onClick={() => void rate(rating.value)}
                  className={`rounded-lg px-3 py-2 text-left text-white disabled:opacity-50 ${rating.style}`}
                >
                  <div className="text-sm font-semibold">
                    {rating.value} · {rating.label}
                  </div>
                  <div className="text-[11px] opacity-80">{rating.hint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}
    </div>
  )
}

export function ReviewPage() {
  const [lastResult, setLastResult] = useState<ReviewResponse | null>(null)
  const { data, isLoading, error } = useQuery<DueReviewResponse>({
    queryKey: ['review-due'],
    queryFn: () => apiGet('/api/review/due?limit=20'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载复习队列…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const current = data.items[0]

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">间隔复习</h1>
          <p className="mt-1 text-sm text-slate-500">
            FSRS 调度 · 目标保持率 90% · 答错题会自动进入队列
          </p>
        </div>
        <div className="text-sm text-slate-500">当前到期 {data.total} 张</div>
      </header>

      {lastResult && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          已记录评分 {lastResult.rating}/4，下次复习：
          {formatDate(lastResult.next_due_at)}（{lastResult.interval_days >= 1 ? `${Math.round(lastResult.interval_days)} 天后` : '约 10 分钟后'}）
        </div>
      )}

      {!current ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
          <div className="flex items-center justify-center gap-2 text-lg font-semibold">
            <Icon name="check-circle" size={20} className="text-emerald-500" />
            复习队列清空了
          </div>
          <p className="mt-2 text-sm text-slate-500">
            没有到期卡片。去完成一个单元或做几道题，答错的题目会自动出现在这里。
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              to="/roadmap"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
            >
              去学习路线
            </Link>
            <Link to="/mistakes" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700">
              看错题本
            </Link>
          </div>
        </div>
      ) : (
        <ReviewCard
          key={`${current.question.id}-${current.card.due_at}`}
          item={current}
          onRated={setLastResult}
        />
      )}
    </div>
  )
}
