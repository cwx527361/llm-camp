import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { apiPost } from '../api'
import type { AttemptResponse, Question } from '../types'
import { CONFIDENCE_LABELS, TYPE_LABELS } from '../types'
import { Icon } from './Icon'
import { Markdown } from './Markdown'

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function correctAnswerText(question: Question): string {
  if (question.type === 'single') {
    const letter = String(question.answer ?? '')
    const index = letter.charCodeAt(0) - 65
    return `${letter}. ${question.options?.[index] ?? ''}`.trim()
  }
  if (question.type === 'multi') {
    const letters = Array.isArray(question.answer) ? question.answer : []
    return letters
      .map((letter) => {
        const index = String(letter).charCodeAt(0) - 65
        return `${letter}. ${question.options?.[index] ?? ''}`
      })
      .join('；')
  }
  if (question.type === 'cloze') {
    return (question.answers ?? []).join(' / ')
  }
  return ''
}

function QuestionView({
  question,
  onAnswered,
  onNext,
  nextLabel = '下一题',
}: {
  question: Question
  onAnswered?: (result: AttemptResponse) => void
  onNext?: () => void
  nextLabel?: string
}) {
  const queryClient = useQueryClient()
  const startedAt = useRef(Date.now())
  const [selectedSingle, setSelectedSingle] = useState<string | null>(null)
  const [selectedMulti, setSelectedMulti] = useState<string[]>([])
  const [clozeInput, setClozeInput] = useState('')
  const [confidence, setConfidence] = useState('fuzzy')
  const [oralStage, setOralStage] = useState<'idle' | 'running' | 'review'>('idle')
  const [secondsLeft, setSecondsLeft] = useState(60)
  const [oralText, setOralText] = useState('')
  const [selfScore, setSelfScore] = useState<number | null>(null)
  const [result, setResult] = useState<AttemptResponse | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (oralStage !== 'running') return
    if (secondsLeft <= 0) {
      setOralStage('review')
      return
    }
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [oralStage, secondsLeft])

  const isOral = question.type === 'oral'
  const isCode = question.type === 'code'
  const isAnswered = result !== null

  const canSubmit = (() => {
    if (isCode || isAnswered || submitting) return false
    if (question.type === 'single') return selectedSingle !== null
    if (question.type === 'multi') return selectedMulti.length > 0
    if (question.type === 'cloze') return clozeInput.trim().length > 0
    if (isOral) return oralStage === 'review' && selfScore !== null
    return false
  })()

  async function submit() {
    if (!canSubmit) return
    setError(null)
    setSubmitting(true)
    const durationMs = Math.min(Date.now() - startedAt.current, 86_400_000)
    const payload: Record<string, unknown> = { confidence, duration_ms: durationMs }
    if (question.type === 'single') payload.answer = selectedSingle
    if (question.type === 'multi') payload.answer = selectedMulti
    if (question.type === 'cloze') payload.answer = clozeInput.trim()
    if (isOral) {
      payload.self_score = selfScore
      payload.answer = oralText.trim() || null
    }
    try {
      const response = await apiPost<AttemptResponse>(
        `/api/questions/${encodeURIComponent(question.id)}/attempt`,
        payload,
      )
      setResult(response)
      onAnswered?.(response)
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['mistakes'] })
      void queryClient.invalidateQueries({ queryKey: ['review-due'] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '提交失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  function toggleMulti(letter: string) {
    if (isAnswered) return
    setSelectedMulti((current) =>
      current.includes(letter)
        ? current.filter((item) => item !== letter)
        : [...current, letter].sort(),
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {TYPE_LABELS[question.type] ?? question.type}
        </span>
        <span className="inline-flex items-center gap-1">
          难度
          <span className="inline-flex items-center text-amber-500">
            {[1, 2, 3, 4, 5].map((index) => (
              <Icon
                key={index}
                name={index <= question.difficulty ? 'star-filled' : 'star'}
                size={13}
              />
            ))}
          </span>
        </span>
        {question.tags.map((tag) => (
          <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 dark:border-slate-700">
            #{tag}
          </span>
        ))}
      </div>

      <div className="mt-3 text-base">
        <Markdown>{question.stem_md}</Markdown>
      </div>

      {question.type === 'single' && (
        <div className="mt-4 grid gap-2">
          {(question.options ?? []).map((option, index) => {
            const letter = OPTION_LETTERS[index] ?? String(index + 1)
            const selected = selectedSingle === letter
            return (
              <button
                key={letter}
                type="button"
                disabled={isAnswered}
                onClick={() => setSelectedSingle(letter)}
                className={`flex items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition disabled:cursor-default ${
                  selected
                    ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                }`}
              >
                <span className="font-semibold">{letter}</span>
                <span>{option}</span>
              </button>
            )
          })}
        </div>
      )}

      {question.type === 'multi' && (
        <div className="mt-4 grid gap-2">
          {(question.options ?? []).map((option, index) => {
            const letter = OPTION_LETTERS[index] ?? String(index + 1)
            const selected = selectedMulti.includes(letter)
            return (
              <button
                key={letter}
                type="button"
                disabled={isAnswered}
                onClick={() => toggleMulti(letter)}
                className={`flex items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition disabled:cursor-default ${
                  selected
                    ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                    selected ? 'border-sky-500 bg-sky-500 text-white' : 'border-slate-400'
                  }`}
                >
                  {selected && <Icon name="check" size={11} strokeWidth={2.4} />}
                </span>
                <span className="font-semibold">{letter}</span>
                <span>{option}</span>
              </button>
            )
          })}
        </div>
      )}

      {question.type === 'cloze' && (
        <div className="mt-4">
          {question.template && (
            <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
              <Markdown>{question.template.replaceAll('{{1}}', ' ____ ')}</Markdown>
            </div>
          )}
          <input
            type="text"
            value={clozeInput}
            disabled={isAnswered}
            onChange={(event) => setClozeInput(event.target.value)}
            placeholder="输入填空答案"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      )}

      {question.type === 'oral' && (
        <div className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
          {oralStage === 'idle' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                口述模式：先组织语言，限时 60 秒；结束后对照要点自评 0–5 分。
              </p>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(60)
                  setOralStage('running')
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
              >
                开始 60 秒口述
              </button>
            </div>
          )}
          {oralStage === 'running' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-2xl font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOralStage('review')}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
                >
                  结束并查看要点
                </button>
              </div>
            </div>
          )}
          {oralStage === 'review' && (
            <div className="space-y-3">
              <div>
                <div className="text-sm font-semibold">参考要点</div>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                  {(question.key_points ?? []).map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
              {(question.follow_ups ?? []).length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-semibold">面试追问</div>
                  {(question.follow_ups ?? []).map((followUp, index) => (
                    <details
                      key={`${followUp.question}-${index}`}
                      className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60"
                    >
                      <summary className="cursor-pointer font-medium">{followUp.question}</summary>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
                        {(followUp.hit_points ?? []).map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              )}
              <textarea
                value={oralText}
                disabled={isAnswered}
                onChange={(event) => setOralText(event.target.value)}
                rows={2}
                placeholder="口述记录 / 自评备注（可选）"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div>
                <div className="mb-1 text-sm font-semibold">自评分数（0–5）</div>
                <div className="flex gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => setSelfScore(score)}
                      className={`h-8 w-8 rounded-lg border text-sm ${
                        selfScore === score
                          ? 'border-sky-500 bg-sky-500 text-white'
                          : 'border-slate-300 hover:border-slate-400 dark:border-slate-700'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-500">≥3 分视为通过，&lt;3 分将进入错题本。</p>
              </div>
            </div>
          )}
        </div>
      )}

      {isCode && (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
          代码题将在 004 实验室中提供沙箱判分。{question.lab_id ? ` Lab: ${question.lab_id}` : ''}
        </div>
      )}

      {!isCode && !isAnswered && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">把握程度</span>
            <div className="flex overflow-hidden rounded-lg border border-slate-300 text-xs dark:border-slate-700">
              {Object.entries(CONFIDENCE_LABELS).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setConfidence(value)}
                  className={`px-2.5 py-1 ${
                    confidence === value
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submit()}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? '判分中…' : isOral ? '提交自评' : '提交答案'}
          </button>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`mt-4 rounded-lg border p-4 ${
            result.correct
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100'
              : 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            {result.correct ? (
              <Icon name="check-circle" size={18} className="text-emerald-600 dark:text-emerald-400" />
            ) : isOral ? (
              <Icon name="alert" size={18} className="text-amber-600 dark:text-amber-400" />
            ) : (
              <Icon name="x-circle" size={18} className="text-red-500" />
            )}
            <span>
              {result.correct
                ? isOral
                  ? '自评通过'
                  : '回答正确'
                : isOral
                  ? '建议再练一次'
                  : '回答错误'}
            </span>
          </div>
          {!isOral && question.type !== 'code' && (
            <div className="mt-1 text-sm">正确答案：{correctAnswerText(question)}</div>
          )}
          {result.in_mistakes && (
            <div className="mt-1 text-sm">已加入错题本与复习队列，稍后会提醒你再练。</div>
          )}
          {result.explanation_md && (
            <div className="mt-2 text-sm">
              <Markdown>{result.explanation_md}</Markdown>
            </div>
          )}
          {result.source?.url && (
            <a
              href={result.source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-xs underline opacity-80 hover:opacity-100"
            >
              来源 · {result.source.license}
            </a>
          )}
          {onNext && (
            <div className="mt-4">
              <button
                type="button"
                onClick={onNext}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
              >
                {nextLabel}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function QuestionPractice({
  questions,
  title = '随堂练习',
}: {
  questions: Question[]
  title?: string
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, AttemptResponse>>({})
  const [finished, setFinished] = useState(false)

  if (questions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500 dark:border-slate-700">
        这个单元暂时还没有练习题。
      </div>
    )
  }

  if (finished) {
    const correct = Object.values(answers).filter((answer) => answer.correct).length
    const wrongQuestions = questions.filter((question) => answers[question.id] && !answers[question.id].correct)
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-lg font-semibold">{title} · 小结</h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          完成 {questions.length} 题，答对 {correct} 题，正确率{' '}
          {Math.round((correct / questions.length) * 100)}%。
        </p>
        {wrongQuestions.length > 0 && (
          <div className="mt-3">
            <div className="text-sm font-medium">需要回看的题</div>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
              {wrongQuestions.map((question) => (
                <li key={question.id}>{question.stem_md.replace(/[*_`#$]/g, '').slice(0, 60)}…</li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-slate-500">错题已进入错题本与复习队列。</p>
          </div>
        )}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setIndex(0)
              setAnswers({})
              setFinished(false)
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
          >
            再练一次
          </button>
          <a
            href="/review"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
          >
            去复习队列
          </a>
        </div>
      </div>
    )
  }

  const question = questions[index]
  const isLast = index === questions.length - 1
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span className="font-medium text-slate-700 dark:text-slate-200">{title}</span>
        <span>
          第 {index + 1} / {questions.length} 题
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-sky-500 transition-all"
          style={{ width: `${((index + 1) / questions.length) * 100}%` }}
        />
      </div>
      <QuestionView
        key={question.id}
        question={question}
        onAnswered={(result) =>
          setAnswers((current) => ({ ...current, [question.id]: result }))
        }
        onNext={isLast ? () => setFinished(true) : () => setIndex((current) => current + 1)}
        nextLabel={isLast ? '查看练习小结' : '下一题'}
      />
    </div>
  )
}
