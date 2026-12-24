import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { apiGet, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { AiInterviewReport } from '../types'

const CATEGORY_LABELS: Record<string, string> = {
  resume_project: '简历项目',
  technical: '技术原理',
  jd_requirements: 'JD 要求',
  system_design: '系统设计',
  behavioral: '行为与协作',
  company_motivation: '动机与文化',
  general: '综合',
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

export function AiInterviewReportPage() {
  const { sessionId = '' } = useParams()
  const { data: report, isLoading, error } = useQuery<AiInterviewReport>({
    queryKey: ['ai-interview-report', sessionId],
    queryFn: () => apiGet(`/api/ai-interviews/${encodeURIComponent(sessionId)}/report`),
    enabled: Boolean(sessionId),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在生成 AI 面试报告…</div>
  if (error || !report) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载 AI 面试报告：{error instanceof Error ? error.message : '未知错误'}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to={`/interview/ai/${sessionId}`} className="text-sky-600 underline">
            返回 AI 考场
          </Link>
          <Link to="/interview/ai" className="text-sky-600 underline">
            返回 AI 面试准备
          </Link>
        </div>
      </div>
    )
  }

  const score = report.total_score ?? 0
  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/interview/ai" className="text-slate-500 hover:text-sky-600">
          ← 返回 AI 面试准备
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/ai-interviews/${encodeURIComponent(sessionId)}/report.md`}
            download={`ai-interview-${sessionId}.md`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:hover:text-sky-300"
          >
            <Icon name="book" size={14} />
            下载 Markdown 报告
          </a>
          <Link
            to="/interview/ai"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            再练一次
          </Link>
        </div>
      </div>

      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/30">
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
              AI INTERVIEW REPORT
            </div>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {report.company ? `${report.company} · ` : ''}
              {report.role} · AI 面试复盘
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>{formatDate(report.completed_at)}</span>
              <span>
                主问题 {report.total_questions} 道 · 已答 {report.answered_count} 轮
              </span>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white/70 px-5 py-3 text-center dark:border-slate-800 dark:bg-slate-900/60">
            <div className="text-[11px] text-slate-500">AI 综合评分</div>
            <div className={`text-4xl font-extrabold tabular-nums ${scoreTone(report.total_score)}`}>
              {Math.round(score)}
              <span className="text-base font-medium text-slate-400"> / 100</span>
            </div>
          </div>
        </div>

        <p className="relative mt-4 rounded-xl bg-white/70 p-3.5 text-sm leading-relaxed text-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
          {report.summary}
        </p>

        {report.dimensions.length > 0 && (
          <div className="relative mt-5 grid gap-3 md:grid-cols-2">
            {report.dimensions.map((dimension) => (
              <div key={dimension.dimension} className="rounded-xl bg-white/70 p-3 dark:bg-slate-900/60">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {dimension.dimension}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {dimension.score} 分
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
        )}
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="check-circle" size={16} className="text-emerald-500" />
            优势总结
          </h2>
          <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {report.strengths.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 dark:border-amber-900 dark:bg-amber-950/20">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="alert" size={16} className="text-amber-500" />
            待改进
          </h2>
          <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {report.improvements.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            TURN BY TURN REVIEW
          </div>
          <h2 className="mt-1 text-xl font-bold">逐轮问答复盘</h2>
          <p className="mt-1 text-xs text-slate-500">
            保留你的原话与 AI 考官评分；把“待改进”变成下一次回答的具体结构。
          </p>
        </div>
        {report.turns.map((turn) => (
          <article
            key={turn.index}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  {turn.index + 1}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ${
                    turn.kind === 'follow_up'
                      ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
                      : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                  }`}
                >
                  {turn.kind === 'follow_up' ? 'AI 追问' : `主问题 ${turn.main_index + 1}`}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {CATEGORY_LABELS[turn.category] ?? turn.category}
                </span>
              </div>
              <span className={`text-sm font-bold tabular-nums ${scoreTone(turn.evaluation.score)}`}>
                {turn.evaluation.score} 分
              </span>
            </div>

            <div className="mt-3 text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
              <Markdown>{turn.prompt}</Markdown>
            </div>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-950/50 dark:text-slate-300">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                我的回答
              </div>
              <div className="mt-1 whitespace-pre-wrap leading-relaxed">{turn.answer}</div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-emerald-50/50 p-3 text-xs dark:bg-emerald-950/20">
                <div className="font-semibold text-emerald-700 dark:text-emerald-300">优点</div>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                  {turn.evaluation.strengths.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-amber-50/50 p-3 text-xs dark:bg-amber-950/20">
                <div className="font-semibold text-amber-700 dark:text-amber-300">改进</div>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                  {turn.evaluation.improvements.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            </div>
            {turn.evaluation.next_advice && (
              <p className="mt-3 text-xs text-slate-500">
                <span className="font-semibold">考官建议：</span>
                {turn.evaluation.next_advice}
              </p>
            )}
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-5 text-center dark:border-slate-700 dark:bg-slate-900/40">
        <div className="text-sm font-semibold">下一步：把弱项变成可复用的面试表达</div>
        <p className="mt-1 text-xs text-slate-500">
          把本场考官追问和改进点沉淀进知识库，或重新诊断简历后再模拟一次。
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Link
            to="/knowledge"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
          >
            打开知识库
          </Link>
          <Link
            to="/interview/ai"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:border-sky-400 dark:border-slate-700"
          >
            再练一场 AI 面试
          </Link>
        </div>
      </section>
    </div>
  )
}
