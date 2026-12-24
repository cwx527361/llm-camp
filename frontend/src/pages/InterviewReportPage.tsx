import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { apiGet, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { InterviewReport, InterviewReportItem } from '../types'

const ITEM_TYPE_LABEL: Record<string, string> = {
  objective: '客观题',
  oral: '口述题',
  project: '项目深挖',
  system: '系统设计',
}

const ITEM_TYPE_STYLE: Record<string, string> = {
  objective: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  oral: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  project: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  system: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`
}

function scoreTone(score: number | null): string {
  if (score === null) return 'text-slate-500'
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400'
  if (score >= 60) return 'text-amber-600 dark:text-amber-400'
  return 'text-rose-600 dark:text-rose-400'
}

function barTone(score: number): string {
  if (score >= 80) return 'bg-emerald-500'
  if (score >= 60) return 'bg-amber-500'
  return 'bg-rose-500'
}

function ReportItemCard({ item }: { item: InterviewReportItem }) {
  const feedback = item.feedback ?? {}
  const response =
    typeof item.response === 'string'
      ? item.response
      : Array.isArray(item.response)
        ? item.response.join('、')
        : ''
  const correctAnswer = Array.isArray(feedback.answer)
    ? feedback.answer.join('、')
    : (feedback.answer ?? '')
  const answerList = feedback.answers?.length ? feedback.answers.join(' / ') : ''
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
            {item.position + 1}
          </span>
          <span className={`rounded-full px-2 py-0.5 font-medium ${ITEM_TYPE_STYLE[item.item_type] ?? ''}`}>
            {ITEM_TYPE_LABEL[item.item_type] ?? item.item_type}
          </span>
          {item.timed_out && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              超时
            </span>
          )}
          {item.self_rating !== null && (
            <span className="text-slate-500">自评 {item.self_rating}/5</span>
          )}
        </div>
        <span className={`text-sm font-bold tabular-nums ${scoreTone(item.score)}`}>
          {Math.round(item.score ?? 0)} 分
        </span>
      </div>

      <div className="mt-3 text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
        <Markdown>{item.prompt_md}</Markdown>
      </div>

      {response ? (
        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-950/50 dark:text-slate-300">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            我的回答
          </div>
          <div className="mt-1 whitespace-pre-wrap leading-relaxed">{response}</div>
        </div>
      ) : (
        <div className="mt-3 text-xs text-slate-400">未记录文字回答。</div>
      )}

      {item.item_type === 'objective' && (
        <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
          <div>
            <span className="font-medium">正确答案：</span>
            {correctAnswer || answerList || '—'}
            {answerList && correctAnswer ? `（${answerList}）` : ''}
          </div>
          {feedback.explanation_md && (
            <div className="leading-relaxed">
              <span className="font-medium">解析：</span>
              {feedback.explanation_md}
            </div>
          )}
        </div>
      )}

      {(feedback.key_points?.length ?? 0) > 0 && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            参考要点
          </div>
          <ul className="mt-1.5 space-y-1">
            {feedback.key_points?.map((point) => (
              <li key={point} className="flex gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <Icon name="check" size={13} className="mt-0.5 shrink-0 text-emerald-500" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(feedback.follow_ups?.length ?? 0) > 0 && (
        <details className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <summary className="cursor-pointer text-xs font-medium text-slate-500">
            追问链（{feedback.follow_ups?.length}）· 点击展开
          </summary>
          <ol className="mt-2 space-y-2">
            {feedback.follow_ups?.map((follow, index) => (
              <li key={follow.question} className="text-xs">
                <div className="font-medium text-slate-700 dark:text-slate-200">
                  Q{index + 1}. {follow.question}
                </div>
                {(follow.hit_points?.length ?? 0) > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {follow.hit_points?.map((point) => (
                      <span
                        key={point}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      >
                        {point}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}

      {feedback.rubric_hint && (
        <div className="mt-3 rounded-xl bg-sky-50/60 p-3 text-xs text-slate-600 dark:bg-sky-950/20 dark:text-slate-300">
          <span className="font-semibold">答题建议：</span>
          {feedback.rubric_hint}
        </div>
      )}
    </article>
  )
}

export function InterviewReportPage() {
  const { sessionId = '' } = useParams()
  const { data: report, isLoading, error } = useQuery<InterviewReport>({
    queryKey: ['interview-report', sessionId],
    queryFn: () => apiGet(`/api/interviews/${encodeURIComponent(sessionId)}/report`),
    enabled: Boolean(sessionId),
  })

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-500">正在生成面试报告…</div>
  }
  if (error || !report) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载面试报告：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to={`/interview/${sessionId}`} className="text-sky-600 underline">
            返回考场
          </Link>
          <Link to="/interview" className="text-sky-600 underline">
            返回模拟面试
          </Link>
        </div>
      </div>
    )
  }

  const score = report.total_score ?? 0
  const isGood = score >= 80
  const isMid = score >= 60 && score < 80

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/interview" className="text-slate-500 hover:text-sky-600">
          ← 返回模拟面试
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/interviews/${encodeURIComponent(sessionId)}/report.md`}
            download={`interview-${sessionId}.md`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:hover:text-sky-300"
          >
            <Icon name="book" size={14} />
            下载 Markdown 报告
          </a>
          <Link
            to="/interview"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            再练一次
          </Link>
        </div>
      </div>

      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/30">
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-600 dark:text-sky-400">
              INTERVIEW REPORT
            </div>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {report.mode_name} · 面试报告
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>{formatDate(report.completed_at)}</span>
              <span>用时 {formatDuration(report.duration_sec)}</span>
              <span>
                完成 {report.answered_count}/{report.total_items} 题
              </span>
            </div>
          </div>
          <div
            className={`rounded-2xl border px-5 py-3 text-center ${
              isGood
                ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30'
                : isMid
                  ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
                  : 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'
            }`}
          >
            <div className="text-[11px] text-slate-500">综合得分</div>
            <div className={`text-4xl font-extrabold tabular-nums ${scoreTone(score)}`}>
              {Math.round(score)}
              <span className="text-base font-medium text-slate-400"> / 100</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {isGood ? '表现稳定，可以进入追问与表达打磨' : isMid ? '基础不错，重点补强低分维度' : '先补核心概念，再做一次同模式模拟'}
            </div>
          </div>
        </div>

        <div className="relative mt-6 grid gap-4 md:grid-cols-2">
          {report.dimensions.map((dimension) => (
            <div key={dimension.dimension} className="rounded-xl bg-white/70 p-3 dark:bg-slate-900/60">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {dimension.dimension}
                </span>
                <span className="font-semibold tabular-nums">
                  {Math.round(dimension.score)} 分 · {dimension.items_count} 题
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full ${barTone(dimension.score)}`}
                  style={{ width: `${Math.max(0, Math.min(100, dimension.score))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="alert" size={16} className="text-amber-500" />
            弱项标签
          </h2>
          {report.weak_tags.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              本次没有明显弱项标签；可以继续用综合模拟与追问链保持手感。
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.weak_tags.map((tag) => (
                <span
                  key={tag.tag}
                  className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  #{tag.tag} × {tag.count}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="compass" size={16} className="text-sky-500" />
            推荐复习单元
          </h2>
          {report.recommended_units.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">暂无关联单元，继续完成学习路线解锁更多内容。</p>
          ) : (
            <div className="mt-3 space-y-2">
              {report.recommended_units.map((unit) => (
                <Link
                  key={unit.id}
                  to={`/units/${unit.slug}`}
                  className="block rounded-xl border border-slate-200 px-3 py-2 transition hover:border-sky-400 hover:bg-sky-50/40 dark:border-slate-800 dark:hover:border-sky-800 dark:hover:bg-sky-950/20"
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-medium">
                    <span>{unit.title}</span>
                    <span className="shrink-0 text-xs text-sky-600 dark:text-sky-400">去复习 →</span>
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">{unit.summary}</div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            QUESTION REVIEW
          </div>
          <h2 className="mt-1 text-xl font-bold">逐题复盘</h2>
          <p className="mt-1 text-xs text-slate-500">
            把没答到的要点和追问链补进知识库；报告只依据你的真实回答与自评，不替你编造表现。
          </p>
        </div>
        {report.items.map((item) => (
          <ReportItemCard key={`${item.position}-${item.ref_id}`} item={item} />
        ))}
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-5 text-center dark:border-slate-700 dark:bg-slate-900/40">
        <div className="text-sm font-semibold">下一步：把薄弱点变成可复习的知识</div>
        <p className="mt-1 text-xs text-slate-500">
          把本次报告中的弱项整理成知识笔记或让 AI 助教针对薄弱标签出 3 道变式题。
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Link
            to="/knowledge"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
          >
            打开知识库
          </Link>
          <Link
            to="/tutor"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
          >
            去问 AI 助教
          </Link>
        </div>
      </section>
    </div>
  )
}
