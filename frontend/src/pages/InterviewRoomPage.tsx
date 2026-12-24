import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { apiGet, apiPost } from '../api'
import { Icon } from '../components/Icon'
import { Markdown } from '../components/Markdown'
import type { InterviewItemState, InterviewSessionState } from '../types'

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

const RATING_LABELS = ['', '需要补强', '有印象但不够稳', '基本能答', '回答完整', '可以带人讲清']

function formatClock(seconds: number | null): string {
  if (seconds === null) return '--:--'
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

function DifficultyStars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500" title={`难度 ${value}/5`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Icon
          key={index}
          name={index <= value ? 'star-filled' : 'star'}
          size={12}
        />
      ))}
    </span>
  )
}

function FeedbackPanel({ item }: { item: InterviewItemState }) {
  const payload = item.payload
  const good = item.correct === true || (item.self_rating ?? 0) >= 3
  const tone = item.timed_out
    ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
    : good
      ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30'
      : 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'
  const isObjective = item.item_type === 'objective'
  return (
    <section className={`mt-5 rounded-2xl border p-4 sm:p-5 ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {item.timed_out ? (
            <Icon name="alert" size={18} className="text-amber-600 dark:text-amber-400" />
          ) : good ? (
            <Icon name="check-circle" size={18} className="text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Icon name="x-circle" size={18} className="text-rose-500" />
          )}
          <span>
            {item.timed_out
              ? '时间到，本题按超时处理'
              : isObjective
                ? item.correct
                  ? '回答正确'
                  : '回答错误'
                : `自评 ${item.self_rating ?? 0}/5 · ${RATING_LABELS[item.self_rating ?? 0] ?? ''}`}
          </span>
        </div>
        <span className="rounded-lg bg-white/70 px-2.5 py-1 text-sm font-bold tabular-nums dark:bg-slate-900/60">
          {Math.round(item.score ?? 0)} / 100
        </span>
      </div>

      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{item.feedback_md}</p>

      {isObjective ? (
        <div className="mt-3 space-y-1.5 rounded-xl bg-white/60 p-3 text-sm dark:bg-slate-900/50">
          {item.response !== null && item.response !== undefined && (
            <div className="text-xs text-slate-500">
              你的回答：<span className="font-medium text-slate-700 dark:text-slate-200">{Array.isArray(item.response) ? item.response.join('、') : String(item.response)}</span>
            </div>
          )}
          {item.correct ? null : (
            <div className="text-sm">
              <span className="font-medium">正确答案：</span>
              {Array.isArray(payload.answer) ? payload.answer.join('、') : payload.answer}
              {Array.isArray(payload.answers) && payload.answers.length > 0
                ? payload.answers.join(' / ')
                : null}
            </div>
          )}
          {payload.explanation_md && (
            <div className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <span className="font-medium">解析：</span>
              {payload.explanation_md}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          {(payload.key_points?.length ?? 0) > 0 && (
            <div className="rounded-xl bg-white/60 p-3 dark:bg-slate-900/50">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                参考要点
              </div>
              <ul className="mt-2 space-y-1.5">
                {payload.key_points?.map((point) => (
                  <li key={point} className="flex gap-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <Icon name="check" size={14} className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(payload.follow_ups?.length ?? 0) > 0 && (
            <div className="rounded-xl bg-white/60 p-3 dark:bg-slate-900/50">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                追问链（{payload.follow_ups?.length}）
              </div>
              <ol className="mt-2 space-y-3">
                {payload.follow_ups?.map((follow, index) => (
                  <li key={follow.question} className="text-sm">
                    <div className="flex gap-2 font-medium text-slate-800 dark:text-slate-100">
                      <span className="shrink-0 text-violet-500">Q{index + 1}</span>
                      <span>{follow.question}</span>
                    </div>
                    {(follow.hit_points?.length ?? 0) > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5 pl-7">
                        {follow.hit_points?.map((point) => (
                          <span
                            key={point}
                            className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/50"
                          >
                            {point}
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {payload.rubric_hint && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold">答题建议：</span>
              {payload.rubric_hint}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

export function InterviewRoomPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [singleAnswer, setSingleAnswer] = useState('')
  const [multiAnswer, setMultiAnswer] = useState<string[]>([])
  const [clozeAnswer, setClozeAnswer] = useState('')
  const [subjectiveAnswer, setSubjectiveAnswer] = useState('')
  const [selfRating, setSelfRating] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const timeoutSent = useRef<number | null>(null)

  const sessionQuery = useQuery<InterviewSessionState>({
    queryKey: ['interview', sessionId],
    queryFn: () => apiGet(`/api/interviews/${encodeURIComponent(sessionId)}`),
    enabled: Boolean(sessionId),
    refetchOnWindowFocus: false,
  })
  const session = sessionQuery.data
  const item = session?.current_item ?? null

  const answerMutation = useMutation({
    mutationFn: (payload: {
      response?: string | string[] | null
      self_rating?: number
      timed_out?: boolean
      time_spent_ms?: number
    }) =>
      apiPost<InterviewSessionState>(
        `/api/interviews/${encodeURIComponent(sessionId)}/answers`,
        payload,
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(['interview', sessionId], data)
      void queryClient.invalidateQueries({ queryKey: ['interviews'] })
    },
  })
  const nextMutation = useMutation({
    mutationFn: () =>
      apiPost<InterviewSessionState>(
        `/api/interviews/${encodeURIComponent(sessionId)}/next`,
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(['interview', sessionId], data)
      if (data.status === 'completed') {
        void queryClient.invalidateQueries({ queryKey: ['interviews'] })
        navigate(`/interview/${sessionId}/report`)
      }
    },
  })
  const abandonMutation = useMutation({
    mutationFn: () =>
      apiPost(`/api/interviews/${encodeURIComponent(sessionId)}/abandon`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['interviews'] })
      navigate('/interview')
    },
  })
  const answerRef = useRef(answerMutation.mutate)
  answerRef.current = answerMutation.mutate

  useEffect(() => {
    setSingleAnswer('')
    setMultiAnswer([])
    setClozeAnswer('')
    setSubjectiveAnswer('')
    setSelfRating(null)
    timeoutSent.current = null
  }, [item?.position])

  useEffect(() => {
    if (!item || item.answered || session?.status !== 'in_progress') {
      setSecondsLeft(null)
      return
    }
    setSecondsLeft(item.time_limit_sec)
    timeoutSent.current = null
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        item.time_limit_sec - Math.floor((Date.now() - startedAt) / 1000),
      )
      setSecondsLeft(remaining)
      if (remaining <= 0) {
        window.clearInterval(timer)
        if (timeoutSent.current !== item.position) {
          timeoutSent.current = item.position
          answerRef.current({
            response: null,
            timed_out: true,
            time_spent_ms: item.time_limit_sec * 1000,
          })
        }
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [item, session?.status])

  if (sessionQuery.isLoading) {
    return <div className="p-8 text-sm text-slate-500">正在加载面试考场…</div>
  }
  if (sessionQuery.error || !session) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-red-600 dark:text-red-400">
          无法加载面试：{sessionQuery.error instanceof Error ? sessionQuery.error.message : '未知错误'}
        </div>
        <Link to="/interview" className="text-sky-600 underline">
          ← 返回模拟面试
        </Link>
      </div>
    )
  }
  if (session.status === 'completed') {
    return <Navigate to={`/interview/${sessionId}/report`} replace />
  }
  if (session.status === 'abandoned') {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-slate-600 dark:text-slate-300">这场面试已放弃，不计入趋势。可以重新开始一场模拟。</div>
        <Link to="/interview" className="text-sky-600 underline">
          ← 返回模拟面试
        </Link>
      </div>
    )
  }
  if (!item) {
    return (
      <div className="space-y-3 p-8 text-sm">
        <div className="text-slate-600 dark:text-slate-300">当前没有待作答题目。</div>
        <Link to="/interview" className="text-sky-600 underline">
          ← 返回模拟面试
        </Link>
      </div>
    )
  }

  const payload = item.payload
  const isObjective = item.item_type === 'objective'
  const qtype = payload.type ?? 'single'
  const elapsedMs = Math.max(0, (item.time_limit_sec - (secondsLeft ?? item.time_limit_sec)) * 1000)
  const mutationError = answerMutation.error || nextMutation.error || abandonMutation.error

  const submitObjective = () => {
    if (qtype === 'multi') {
      if (multiAnswer.length === 0) return
      answerMutation.mutate({ response: multiAnswer, time_spent_ms: elapsedMs })
    } else if (qtype === 'cloze') {
      if (!clozeAnswer.trim()) return
      answerMutation.mutate({ response: clozeAnswer.trim(), time_spent_ms: elapsedMs })
    } else {
      if (!singleAnswer) return
      answerMutation.mutate({ response: singleAnswer, time_spent_ms: elapsedMs })
    }
  }

  const submitSubjective = () => {
    if (!subjectiveAnswer.trim() || selfRating === null) return
    answerMutation.mutate({
      response: subjectiveAnswer.trim(),
      self_rating: selfRating,
      time_spent_ms: elapsedMs,
    })
  }

  const objectiveDisabled =
    answerMutation.isPending ||
    (qtype === 'multi'
      ? multiAnswer.length === 0
      : qtype === 'cloze'
        ? !clozeAnswer.trim()
        : !singleAnswer)

  const isLast = session.current_index + 1 >= session.total_items

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/interview" className="text-slate-500 hover:text-sky-600">
          ← 返回模拟面试
        </Link>
        <button
          type="button"
          disabled={abandonMutation.isPending}
          onClick={() => {
            if (window.confirm('确定放弃本场模拟面试吗？已答题目将保留，但不计入完成趋势。')) {
              abandonMutation.mutate()
            }
          }}
          className="text-xs text-slate-400 hover:text-rose-600 disabled:opacity-50"
        >
          {abandonMutation.isPending ? '正在放弃…' : '放弃本次面试'}
        </button>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
              {session.mode_name}
            </div>
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
              <span>
                第 {session.current_index + 1} / {session.total_items} 题
              </span>
              <span className="text-slate-300">·</span>
              <span>已答 {session.answered_count} 题</span>
            </div>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold tabular-nums ${
              secondsLeft !== null && secondsLeft <= 10
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-300'
            }`}
            aria-label="剩余时间"
          >
            <Icon name="gauge" size={16} />
            {item.answered ? '已作答' : formatClock(secondsLeft)}
          </div>
        </div>
        <div className="mt-3 flex gap-1.5">
          {session.items.map((summary) => (
            <span
              key={summary.position}
              title={`第 ${summary.position + 1} 题`}
              className={`h-1.5 flex-1 rounded-full ${
                summary.position === session.current_index
                  ? 'bg-sky-500'
                  : summary.answered
                    ? summary.timed_out
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                    : 'bg-slate-200 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>
      </header>

      {mutationError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          操作失败：{mutationError instanceof Error ? mutationError.message : '未知错误'}
        </div>
      )}

      <main className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className={`rounded-full px-2 py-0.5 font-medium ${ITEM_TYPE_STYLE[item.item_type] ?? ''}`}>
            {ITEM_TYPE_LABEL[item.item_type] ?? item.item_type}
          </span>
          <DifficultyStars value={item.difficulty} />
          {item.tags.map((tag) => (
            <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 text-slate-500 dark:border-slate-700">
              #{tag}
            </span>
          ))}
        </div>

        {payload.title && item.item_type !== 'objective' && (
          <h1 className="mt-3 text-lg font-bold">{payload.title}</h1>
        )}
        <div className="mt-3 text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
          <Markdown>{item.prompt_md}</Markdown>
        </div>

        {!item.answered ? (
          <div className="mt-5">
            {isObjective ? (
              <div>
                {qtype === 'cloze' ? (
                  <div>
                    <label htmlFor="cloze-answer" className="text-xs font-medium text-slate-500">
                      填入空格答案
                    </label>
                    <input
                      id="cloze-answer"
                      aria-label="填空答案"
                      value={clozeAnswer}
                      onChange={(event) => setClozeAnswer(event.target.value)}
                      placeholder="输入答案…"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-sky-950"
                    />
                  </div>
                ) : (
                  <div className="space-y-2" role={qtype === 'multi' ? 'group' : 'radiogroup'} aria-label="选项">
                    {(payload.options ?? []).map((option, index) => {
                      const letter = String.fromCharCode(65 + index)
                      const selected =
                        qtype === 'multi'
                          ? multiAnswer.includes(letter)
                          : singleAnswer === letter
                      return (
                        <button
                          key={letter}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            if (qtype === 'multi') {
                              setMultiAnswer((current) =>
                                current.includes(letter)
                                  ? current.filter((value) => value !== letter)
                                  : [...current, letter],
                              )
                            } else {
                              setSingleAnswer(letter)
                            }
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                            selected
                              ? 'border-sky-500 bg-sky-50 text-slate-900 dark:border-sky-700 dark:bg-sky-950/40 dark:text-slate-100'
                              : 'border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-950/30'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                              selected
                                ? 'border-sky-500 bg-sky-500 text-white'
                                : 'border-slate-400'
                            }`}
                          >
                            {selected && <Icon name="check" size={11} strokeWidth={2.4} />}
                          </span>
                          <span className="font-semibold">{letter}</span>
                          <span>{option}</span>
                        </button>
                      )
                    })}
                    {qtype === 'multi' && (
                      <p className="text-[11px] text-slate-400">多选题：可选择多个选项，完全一致才得分。</p>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  disabled={objectiveDisabled}
                  onClick={submitObjective}
                  className="mt-4 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-200"
                >
                  {answerMutation.isPending ? '提交中…' : '提交答案'}
                </button>
              </div>
            ) : (
              <div>
                <label htmlFor="subjective-answer" className="text-xs font-medium text-slate-500">
                  写下你的回答 / 答题提纲（建议先组织“观点 → 依据 → 例子 → 边界”）
                </label>
                <textarea
                  id="subjective-answer"
                  aria-label="回答内容"
                  value={subjectiveAnswer}
                  onChange={(event) => setSubjectiveAnswer(event.target.value)}
                  rows={7}
                  placeholder="先写下你能在当前时间内讲出的要点；提交后会展示参考要点与追问链，供你诚实自评。"
                  className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-relaxed outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-sky-950"
                />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-500">对照把握程度自评</span>
                  <div className="flex items-center gap-1" role="group" aria-label="自评星级">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-label={`自评 ${value} 星`}
                        aria-pressed={selfRating === value}
                        onClick={() => setSelfRating(value)}
                        className={`rounded-md p-1 transition ${
                          selfRating !== null && value <= selfRating
                            ? 'text-amber-500'
                            : 'text-slate-300 hover:text-amber-400 dark:text-slate-600'
                        }`}
                      >
                        <Icon
                          name={selfRating !== null && value <= selfRating ? 'star-filled' : 'star'}
                          size={20}
                        />
                      </button>
                    ))}
                  </div>
                  {selfRating !== null && (
                    <span className="text-xs text-slate-500">{RATING_LABELS[selfRating]}</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!subjectiveAnswer.trim() || selfRating === null || answerMutation.isPending}
                  onClick={submitSubjective}
                  className="mt-4 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-200"
                >
                  {answerMutation.isPending ? '提交中…' : '提交回答并自评'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <FeedbackPanel item={item} />
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                复盘 30 秒：把没答到的关键词和下一步补强写进知识库。
              </span>
              <button
                type="button"
                disabled={nextMutation.isPending}
                onClick={() => nextMutation.mutate()}
                className="rounded-xl bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {nextMutation.isPending
                  ? '正在生成…'
                  : isLast
                    ? '完成并查看报告 →'
                    : '下一题 →'}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
