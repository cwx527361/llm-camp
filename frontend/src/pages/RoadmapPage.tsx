import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api'
import { Icon } from '../components/Icon'
import type {
  CurriculumData,
  CurriculumModule,
  CurriculumStage,
  PlanWeek,
  ResourceBase,
  UnitSummary,
} from '../types'

const MODULE_KIND: Record<string, string> = {
  core: '核心单元',
  practice: '实践',
  capstone: '综合实战',
}

const MODULE_KIND_STYLE: Record<string, string> = {
  core: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  practice: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  capstone: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
}

const UNIT_STATE_LABEL: Record<string, string> = {
  done: '已完成',
  available: '可学习',
  locked: '待解锁',
}

const UNIT_STATE_STYLE: Record<string, string> = {
  done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  available: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  locked: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
}

function ProgressBar({ percent, tone = 'sky' }: { percent: number; tone?: 'sky' | 'emerald' }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div
        className={`h-full rounded-full transition-all ${tone === 'emerald' ? 'bg-emerald-500' : 'bg-sky-500'}`}
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </div>
  )
}

function ResourceDetails({
  resources,
  defaultOpen = false,
}: {
  resources: ResourceBase[]
  defaultOpen?: boolean
}) {
  if (resources.length === 0) return null
  return (
    <details
      open={defaultOpen}
      className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/30"
    >
      <summary className="cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
        学习资源（{resources.length}）· 点击展开/收起
      </summary>
      <ul className="mt-2 space-y-2">
        {resources.map((resource) => (
          <li key={resource.id} className="text-xs">
            <a
              href={resource.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-sky-600 underline hover:text-sky-500 dark:text-sky-400"
            >
              {resource.title} ↗
            </a>
            <span className="ml-2 text-[10px] text-slate-400">
              {resource.kind} · {resource.language === 'zh-CN' ? '中文' : '英文'} ·{' '}
              {resource.license}
            </span>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{resource.why}</p>
          </li>
        ))}
      </ul>
    </details>
  )
}

function PracticeBlock({ module }: { module: CurriculumModule }) {
  const practice = module.practice
  return (
    <div className="rounded-lg border border-violet-100 bg-violet-50/50 p-3 text-xs dark:border-violet-950 dark:bg-violet-950/20">
      <div className="flex items-center gap-1.5 font-semibold text-violet-900 dark:text-violet-200">
        <Icon name="terminal" size={15} />
        MiniMind 实践：{practice.title}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">来源：{practice.source}</div>
      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        {practice.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
        <Icon name="check-circle" size={13} />
        验收：{practice.acceptance}
      </div>
    </div>
  )
}

function UnitLink({ unit }: { unit: UnitSummary }) {
  const state = unit.state ?? 'available'
  const locked = state === 'locked'
  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="font-medium">{unit.title}</div>
        <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">{unit.summary}</div>
      </div>
      <span
        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
          UNIT_STATE_STYLE[state] ?? UNIT_STATE_STYLE.available
        }`}
      >
        {UNIT_STATE_LABEL[state] ?? state}
      </span>
    </div>
  )
  if (locked) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm opacity-75 dark:border-slate-800 dark:bg-slate-950/30">
        {content}
      </div>
    )
  }
  return (
    <Link
      to={`/units/${unit.slug}`}
      className="block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm transition hover:border-sky-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {content}
    </Link>
  )
}

function ModuleCard({ module }: { module: CurriculumModule }) {
  const isResourceMode = module.learning_mode === 'resource-practice'
  const isLessonMode = module.learning_mode === 'lesson' && module.lesson !== null
  const allLocked =
    module.units.length > 0 &&
    module.units.every((unit) => (unit.state ?? 'available') === 'locked')
  const statusLabel =
    module.progress.state === 'done'
      ? '已完成'
      : module.progress.state === 'in_progress'
        ? '进行中'
        : isLessonMode
          ? '站内讲义'
        : isResourceMode
          ? '资源 + 实践'
          : allLocked
            ? '待解锁'
            : '可学习'
  const statusStyle =
    module.progress.state === 'done'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
      : module.progress.state === 'in_progress'
        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
        : isLessonMode
          ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200'
        : isResourceMode
          ? 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200'
          : allLocked
            ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
            : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                MODULE_KIND_STYLE[module.kind] ?? MODULE_KIND_STYLE.core
              }`}
            >
              {MODULE_KIND[module.kind] ?? module.kind}
            </span>
            <span className="text-slate-400">约 {module.est_minutes} 分钟</span>
            {module.progress.total_units > 0 && (
              <span className="text-slate-400">
                单元 {module.progress.completed_units}/{module.progress.total_units}
              </span>
            )}
          </div>
          <h3 className="mt-1 font-semibold">{module.title}</h3>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle}`}>
          {statusLabel}
        </span>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {module.summary}
      </p>

      {module.outcomes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
          {module.outcomes.map((outcome) => (
            <li key={outcome} className="flex gap-1.5">
              <span className="shrink-0 text-sky-500">
                <Icon name="check" size={14} />
              </span>
              <span>{outcome}</span>
            </li>
          ))}
        </ul>
      )}

      {module.progress.total_units > 0 && (
        <div className="mt-3">
          <ProgressBar
            percent={module.progress.percent}
            tone={module.progress.state === 'done' ? 'emerald' : 'sky'}
          />
        </div>
      )}

      {module.units.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="text-xs font-medium text-slate-500">本地深度单元</div>
          {module.units.map((unit) => (
            <UnitLink key={unit.id} unit={unit} />
          ))}
        </div>
      )}

      {isLessonMode && module.lesson && (
        <Link
          to={`/lessons/${module.lesson.id}`}
          className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50/70 p-3 transition hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950/30"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[11px] text-slate-500">
              <Icon name="book" size={13} />
              站内讲义 · 约 {module.lesson.est_minutes} 分钟
            </div>
            <div className="mt-0.5 text-sm font-medium">{module.lesson.title}</div>
            <div className="mt-0.5 text-xs text-slate-500">{module.lesson.summary}</div>
          </div>
          <span className="shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white">
            {module.lesson.progress.status === 'done' ? (
              <span className="inline-flex items-center gap-1">
                已读 <Icon name="check" size={13} />
              </span>
            ) : (
              '开始学习 →'
            )}
          </span>
        </Link>
      )}

      <div className="mt-3 space-y-2">
        <ResourceDetails
          resources={module.resources}
          defaultOpen={isResourceMode}
        />
        <PracticeBlock module={module} />
      </div>
    </section>
  )
}

function StageSection({ stage }: { stage: CurriculumStage }) {
  return (
    <section id={`stage-${stage.id}`} className="scroll-mt-24 space-y-4">
      <header className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-800">
              <Icon name={stage.icon || 'spark'} size={24} className="text-sky-600 dark:text-sky-300" />
            </div>
            <div>
              <div className="text-xs text-slate-500">
                Stage {stage.order} · 约 {stage.est_weeks} 周
              </div>
              <h2 className="mt-0.5 text-xl font-bold">{stage.title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{stage.goal}</p>
            </div>
          </div>
          <div className="min-w-40 text-right text-xs text-slate-500">
            <span className="font-medium">
              {stage.progress.state === 'done'
                ? '已完成'
                : stage.progress.state === 'in_progress'
                  ? '进行中'
                  : '未开始'}
            </span>
            <div className="mt-2 w-40">
              <ProgressBar
                percent={stage.progress.percent}
                tone={stage.progress.state === 'done' ? 'emerald' : 'sky'}
              />
            </div>
            <div className="mt-1">
              {stage.progress.total_items > 0
                ? `${stage.progress.completed_items}/${stage.progress.total_items} 学习项 · ${stage.progress.percent}%`
                : '资源 + 实践阶段'}
            </div>
            {stage.progress.total_lessons > 0 && (
              <div className="mt-0.5 text-[11px] text-slate-400">
                {stage.progress.completed_units}/{stage.progress.total_units} 单元 ·{' '}
                {stage.progress.completed_lessons}/{stage.progress.total_lessons} 讲义
              </div>
            )}
          </div>
        </div>
        <ul className="mt-4 grid gap-1.5 text-xs text-slate-600 md:grid-cols-3 dark:text-slate-300">
          {stage.outcomes.map((outcome) => (
            <li key={outcome} className="flex gap-1.5">
              <span className="shrink-0 text-sky-500">→</span>
              <span>{outcome}</span>
            </li>
          ))}
        </ul>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        {stage.modules.map((module) => (
          <ModuleCard key={module.id} module={module} />
        ))}
      </div>
    </section>
  )
}

function PlanSection({
  plans,
  defaultPlan,
}: {
  plans: CurriculumData['plans']
  defaultPlan: string | null
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  if (plans.length === 0) return null
  const active =
    plans.find((plan) => plan.id === selectedId) ??
    plans.find((plan) => plan.id === defaultPlan) ??
    plans[0]

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">周学习计划</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            按周拆解目标、单元、实践与验收；进度会跟随本地单元完成状态实时更新。
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              aria-pressed={active.id === plan.id}
              onClick={() => setSelectedId(plan.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition ${
                active.id === plan.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {plan.title}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{active.description}</p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {active.weeks.map((week) => (
          <PlanWeekCard key={week.week} week={week} />
        ))}
      </div>
    </section>
  )
}

function PlanWeekCard({ week }: { week: PlanWeek }) {
  return (
    <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <span className="rounded-full bg-slate-900 px-2 py-0.5 font-medium text-white dark:bg-slate-100 dark:text-slate-900">
          第 {week.week} 周
        </span>
        {week.stage && (
          <span className="inline-flex items-center gap-1">
            <Icon name={week.stage.icon} size={13} />
            {week.stage.short_title}
          </span>
        )}
      </div>
      <h3 className="mt-2 font-semibold">{week.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{week.focus}</p>

      {week.units.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {week.units.map((unit) => {
            const state = unit.state ?? 'available'
            return state === 'locked' ? (
              <span
                key={unit.id}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800"
              >
                <span className="inline-flex items-center gap-1">
                  <Icon name="lock" size={11} />
                  {unit.title}
                </span>
              </span>
            ) : (
              <Link
                key={unit.id}
                to={`/units/${unit.slug}`}
                className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] text-sky-800 hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200"
              >
                <span className="inline-flex items-center gap-1">
                  {state === 'done' && <Icon name="check" size={11} />}
                  {unit.title}
                </span>
              </Link>
            )
          })}
        </div>
      )}

      {week.lessons.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {week.lessons.map((lesson) => (
            <Link
              key={lesson.id}
              to={`/lessons/${lesson.id}`}
              className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] text-teal-800 hover:border-teal-400 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200"
            >
              <span className="inline-flex items-center gap-1">
                <Icon name="book" size={12} />
                {lesson.progress.status === 'done' && <Icon name="check" size={11} />}
                {lesson.title}
              </span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        <div>
          <span className="font-semibold text-violet-700 dark:text-violet-300">实践：</span>
          {week.practice}
        </div>
        <div>
          <span className="font-semibold text-emerald-700 dark:text-emerald-300">验收：</span>
          {week.checkpoint}
        </div>
      </div>

      {week.resources.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
          {week.resources.map((resource) => (
            <a
              key={resource.id}
              href={resource.url}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 underline hover:text-sky-500 dark:text-sky-400"
            >
              {resource.title} ↗
            </a>
          ))}
        </div>
      )}
    </article>
  )
}

export function RoadmapPage() {
  const { data, isLoading, error } = useQuery<CurriculumData>({
    queryKey: ['curriculum'],
    queryFn: () => apiGet('/api/curriculum'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载学习路线…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  const overallPercent =
    data.totals.items > 0
      ? Math.round((data.totals.completed_items / data.totals.items) * 100)
      : 0

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <header className="rounded-2xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-50 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium uppercase tracking-wide text-sky-700 dark:text-sky-300">
              Learning Path · v{data.version} · 更新于 {data.updated_at}
            </div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{data.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {data.subtitle}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              to="/resources"
              className="rounded-lg border border-slate-300 bg-white/70 px-3 py-2 text-sm hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900/60"
            >
              学习资源库
            </Link>
            <Link
              to="/dashboard"
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
            >
              回到今日计划
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="flex justify-between text-sm">
              <span className="font-medium">总进度</span>
              <span className="text-slate-500">
                {data.totals.completed_items}/{data.totals.items} 学习项 · {overallPercent}%
              </span>
            </div>
            <div className="mt-2">
              <ProgressBar percent={overallPercent} tone="emerald" />
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              {data.totals.completed_units}/{data.totals.units} 个深度单元 ·{' '}
              {data.totals.completed_lessons}/{data.totals.lessons} 篇站内讲义
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
              <div className="rounded-lg bg-white/70 p-2 dark:bg-slate-900/60">
                <div className="text-base font-semibold">{data.estimated_weeks} 周</div>
                <div className="text-slate-500">建议周期</div>
              </div>
              <div className="rounded-lg bg-white/70 p-2 dark:bg-slate-900/60">
                <div className="text-base font-semibold">{data.totals.stages}</div>
                <div className="text-slate-500">阶段</div>
              </div>
              <div className="rounded-lg bg-white/70 p-2 dark:bg-slate-900/60">
                <div className="text-base font-semibold">{data.totals.modules}</div>
                <div className="text-slate-500">学习模块</div>
              </div>
              <div className="rounded-lg bg-white/70 p-2 dark:bg-slate-900/60">
                <div className="text-base font-semibold">{data.totals.lessons}</div>
                <div className="text-slate-500">站内讲义</div>
              </div>
              <div className="rounded-lg bg-white/70 p-2 dark:bg-slate-900/60">
                <div className="text-base font-semibold">{data.totals.resources}</div>
                <div className="text-slate-500">精选资源</div>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="text-sm font-semibold">怎么用这条路线</div>
            <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {data.how_to_use.map((tip, index) => (
                <li key={tip} className="flex gap-2">
                  <span className="font-semibold text-sky-600 dark:text-sky-400">
                    {index + 1}.
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <nav className="mt-5 flex flex-wrap gap-1.5 text-xs" aria-label="阶段导航">
          {data.stages.map((stage) => (
            <a
              key={stage.id}
              href={`#stage-${stage.id}`}
              className="rounded-full border border-slate-300 bg-white/60 px-2.5 py-1 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:text-sky-300"
            >
              <Icon name={stage.icon} size={14} className="mr-1 text-sky-600 dark:text-sky-300" />
              {stage.order}. {stage.short_title}
              <span className="ml-1 text-slate-400">{stage.progress.percent}%</span>
            </a>
          ))}
        </nav>
      </header>

      <PlanSection plans={data.plans} defaultPlan={data.default_plan} />

      <div className="space-y-8">
        {data.stages.map((stage) => (
          <StageSection key={stage.id} stage={stage} />
        ))}
      </div>

      <footer className="text-center text-xs text-slate-400">
        最后更新：{data.updated_at} · 内容与资源均可版本化维护；外部资源只作导读，链接到原文。
      </footer>
    </div>
  )
}
