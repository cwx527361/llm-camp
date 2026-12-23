import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPost, formatDate } from '../api'
import { Markdown } from '../components/Markdown'
import { QuestionPractice } from '../components/QuestionPractice'
import type { MistakesResponse } from '../types'
import { TYPE_LABELS } from '../types'

export function MistakesPage() {
  const queryClient = useQueryClient()
  const [expanded, setExpanded] = useState<string | null>(null)
  const { data, isLoading, error } = useQuery<MistakesResponse>({
    queryKey: ['mistakes'],
    queryFn: () => apiGet('/api/mistakes'),
  })
  const resolveMutation = useMutation({
    mutationFn: (questionId: string) =>
      apiPost(`/api/mistakes/${encodeURIComponent(questionId)}/resolve`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mistakes'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载错题本…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">错题本</h1>
          <p className="mt-1 text-sm text-slate-500">
            最近一次答错或复习评分为 Again / Hard 的题目。掌握后手动标记。
          </p>
        </div>
        <div className="text-sm text-slate-500">待掌握 {data.total} 题</div>
      </header>

      {data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
          <div className="text-lg font-semibold">错题本是空的</div>
          <p className="mt-2 text-sm text-slate-500">
            去学习路线做几道随堂题；答错后会自动收进这里并加入复习队列。
          </p>
          <Link
            to="/roadmap"
            className="mt-4 inline-block rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
          >
            去学习路线
          </Link>
        </div>
      ) : (
        data.items.map((item) => (
          <section
            key={item.question.id}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {TYPE_LABELS[item.question.type] ?? item.question.type}
                </span>
                <span>难度 {item.question.difficulty}/5</span>
                <span>累计答错 {item.wrong_count} 次</span>
                <span>最近：{formatDate(item.last_wrong_at)}</span>
                {item.question.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700">
                    #{tag}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((current) =>
                      current === item.question.id ? null : item.question.id,
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {expanded === item.question.id ? '收起' : '重做'}
                </button>
                <button
                  type="button"
                  disabled={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate(item.question.id)}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  标记已掌握
                </button>
              </div>
            </div>

            <div className="mt-3 text-sm">
              <Markdown>{item.question.stem_md}</Markdown>
            </div>

            {expanded === item.question.id && (
              <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <QuestionPractice questions={[item.question]} title="错题重做" />
              </div>
            )}
          </section>
        ))
      )}
    </div>
  )
}
