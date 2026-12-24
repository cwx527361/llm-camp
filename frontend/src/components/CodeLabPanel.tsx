import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { apiGet, apiPost, formatDate } from '../api'
import { Icon } from './Icon'
import type { LabDetail, LabRunResponse } from '../types'

const CodeEditor = lazy(() => import('./CodeEditor'))

const STATUS_LABELS: Record<string, string> = {
  passed: '全部通过',
  failed: '测试失败',
  timeout: '运行超时',
  error: '运行错误',
}

export function CodeLabPanel({ lab }: { lab: LabDetail }) {
  const queryClient = useQueryClient()
  const [code, setCode] = useState(lab.starter ?? '')
  const [result, setResult] = useState<LabRunResponse | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hints, setHints] = useState<Record<number, string>>({})
  const [activeHint, setActiveHint] = useState<number | null>(null)
  const [hintError, setHintError] = useState<string | null>(null)

  async function run() {
    if (running) return
    setRunning(true)
    setError(null)
    try {
      const response = await apiPost<LabRunResponse>(`/api/labs/${lab.id}/run`, { code })
      setResult(response)
      void queryClient.invalidateQueries({ queryKey: ['labs'] })
      void queryClient.invalidateQueries({ queryKey: ['lab', lab.id] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '运行失败')
    } finally {
      setRunning(false)
    }
  }

  async function showHint(level: number) {
    setHintError(null)
    setActiveHint(level)
    if (hints[level]) return
    try {
      const data = await apiGet<{ hint: string }>(`/api/labs/${lab.id}/hint?level=${level}`)
      setHints((current) => ({ ...current, [level]: data.hint }))
    } catch (caught) {
      setHintError(caught instanceof Error ? caught.message : '提示加载失败')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-600 dark:text-slate-300">
          {lab.signature && <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">{lab.signature}</code>}
          <span className="ml-2 text-xs text-slate-500">超时 {lab.timeout_seconds ?? 10}s</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(Array.from({ length: lab.hint_count ?? 0 }, (_, index) => index + 1)).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => void showHint(level)}
              className={`rounded-lg border px-2.5 py-1 text-xs ${
                activeHint === level
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                  : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              提示 {level}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setCode(lab.starter ?? '')
              setResult(null)
              setError(null)
            }}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            重置代码
          </button>
        </div>
      </div>

      {activeHint !== null && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {hintError ?? hints[activeHint] ?? '正在加载提示…'}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
        <Suspense
          fallback={
            <textarea
              aria-label="Python 代码"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="h-[440px] w-full bg-slate-950 p-4 font-mono text-sm text-slate-100 outline-none"
            />
          }
        >
          <CodeEditor value={code} onChange={setCode} onRun={() => void run()} />
        </Suspense>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={running || !code.trim()}
          onClick={() => void run()}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
        >
          {running ? '运行测试中…' : '运行测试（⌘/Ctrl + Enter）'}
        </button>
        <span className="text-xs text-slate-500">
          代码在临时目录中通过 `python -I -m pytest` 运行，默认 10 秒超时。
        </span>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {result && (
        <section
          className={`rounded-xl border p-4 ${
            result.passed
              ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50'
              : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              {result.passed ? (
                <Icon name="check-circle" size={18} className="text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Icon name="x-circle" size={18} className="text-red-500" />
              )}
              {STATUS_LABELS[result.status] ?? result.status}
            </div>
            <div className="text-xs text-slate-500">
              {result.duration_ms} ms · {formatDate(result.created_at)} · MD5 {result.code_md5.slice(0, 8)}…
            </div>
          </div>
          {result.tests.length > 0 && (
            <ul className="mt-3 space-y-2">
              {result.tests.map((test) => (
                <li
                  key={test.name}
                  className="rounded-lg bg-white/70 px-3 py-2 text-sm dark:bg-slate-950/50"
                >
                  <div className="flex items-center gap-2">
                    {test.passed ? (
                      <Icon name="check-circle" size={15} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Icon name="x-circle" size={15} className="text-red-500" />
                    )}
                    <code className="text-xs">{test.name}</code>
                  </div>
                  {!test.passed && test.message && (
                    <pre className="mt-1 whitespace-pre-wrap text-xs text-red-700 dark:text-red-300">
                      {test.message}
                    </pre>
                  )}
                </li>
              ))}
            </ul>
          )}
          {result.stdout.trim() && (
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-slate-500">stdout</summary>
              <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-3 text-slate-100">
                {result.stdout}
              </pre>
            </details>
          )}
          {result.stderr.trim() && (
            <details className="mt-2 text-xs" open={!result.passed}>
              <summary className="cursor-pointer text-slate-500">stderr</summary>
              <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-3 text-red-200">
                {result.stderr}
              </pre>
            </details>
          )}
        </section>
      )}
    </div>
  )
}
