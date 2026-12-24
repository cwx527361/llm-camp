import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { apiDelete, apiGet, apiPost, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { LessonDetail } from '../types'

export function LessonPage() {
  const { lessonId = '' } = useParams()
  const queryClient = useQueryClient()
  const { data: lesson, isLoading, error } = useQuery<LessonDetail>({
    queryKey: ['lesson', lessonId],
    queryFn: () => apiGet(`/api/lessons/${encodeURIComponent(lessonId)}`),
    enabled: Boolean(lessonId),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] })
    void queryClient.invalidateQueries({ queryKey: ['curriculum'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }
  const completeMutation = useMutation({
    mutationFn: () =>
      apiPost(`/api/lessons/${encodeURIComponent(lessonId)}/complete`),
    onSuccess: invalidate,
  })
  const undoMutation = useMutation({
    mutationFn: () =>
      apiDelete(`/api/lessons/${encodeURIComponent(lessonId)}/complete`),
    onSuccess: invalidate,
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载站内讲义…</div>
  if (error || !lesson) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载讲义：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <Link to="/roadmap" className="text-sky-600 underline">
          ← 返回学习路线
        </Link>
      </div>
    )
  }

  const isDone = lesson.progress.status === 'done'

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/roadmap" className="text-slate-500 hover:text-sky-600">
          ← 返回学习路线
        </Link>
        <div className="flex items-center gap-3 text-xs">
          {lesson.stage && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Icon name={lesson.stage.icon} size={14} className="text-sky-600 dark:text-sky-300" />
              Stage {lesson.stage.order} · {lesson.stage.short_title}
            </span>
          )}
          <Link to="/tutor" className="text-sky-600 underline">
            带着问题问 AI 助教 →
          </Link>
        </div>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-200">
            <Icon name="book" size={13} />
            站内讲义
          </span>
          <span>约 {lesson.est_minutes} 分钟</span>
          <span>v{lesson.version}</span>
          {isDone && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              已完成 <Icon name="check" size={12} />
            </span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold">{lesson.title}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{lesson.summary}</p>

        {lesson.objectives.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-semibold">读完你应该能</div>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
              {lesson.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          {isDone ? (
            <>
              <span className="text-sm text-emerald-700 dark:text-emerald-300">
                已完成{lesson.progress.completed_at ? ` · ${formatDate(lesson.progress.completed_at)}` : ''}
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
            <button
              type="button"
              disabled={completeMutation.isPending}
              onClick={() => completeMutation.mutate()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {completeMutation.isPending ? '保存中…' : '读完了，标记完成'}
            </button>
          )}
          <span className="text-xs text-slate-500">
            站内讲义无需跳转外部网站；原文链接仅作核对与延伸阅读。
          </span>
        </div>
      </header>

      <article className="rounded-xl border border-slate-200 bg-white p-6 lg:p-8 dark:border-slate-800 dark:bg-slate-900">
        <Markdown>{lesson.content_md}</Markdown>
      </article>

      {lesson.module?.practice && (
        <section className="rounded-xl border border-violet-100 bg-violet-50/50 p-5 dark:border-violet-950 dark:bg-violet-950/20">
          <h2 className="flex items-center gap-1.5 text-lg font-semibold">
            <Icon name="terminal" size={18} />
            MiniMind 实践与验收
          </h2>
          <div className="mt-1 text-sm font-medium">{lesson.module.practice.title}</div>
          <div className="text-xs text-slate-500">来源：{lesson.module.practice.source}</div>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
            {lesson.module.practice.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="mt-3 flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
            <Icon name="check-circle" size={16} />
            验收：{lesson.module.practice.acceptance}
          </div>
        </section>
      )}

      {lesson.resources.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">延伸阅读（可选）</h2>
          <p className="mt-1 text-xs text-slate-500">
            本讲内容可以独立学习；以下资源用于核对原文与继续深入。
          </p>
          <ul className="mt-2 space-y-2">
            {lesson.resources.map((resource) => (
              <li key={resource.id} className="text-sm">
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-sky-600 underline hover:text-sky-500 dark:text-sky-400"
                >
                  {resource.title} ↗
                </a>
                <span className="ml-2 text-[11px] text-slate-400">
                  {resource.kind} · {resource.license}
                </span>
                <p className="mt-0.5 text-xs text-slate-500">{resource.why}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
        {lesson.prev_lesson ? (
          <Link
            to={`/lessons/${lesson.prev_lesson.id}`}
            className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            ← 上一篇：{lesson.prev_lesson.title}
          </Link>
        ) : (
          <span />
        )}
        {lesson.next_lesson ? (
          <Link
            to={`/lessons/${lesson.next_lesson.id}`}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            下一篇：{lesson.next_lesson.title} →
          </Link>
        ) : (
          <Link to="/roadmap" className="text-sky-600 underline">
            回到学习路线 →
          </Link>
        )}
      </nav>
    </div>
  )
}
