import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPost, formatDate } from '../api'
import type { ExperimentItem, ExperimentRunResponse } from '../types'

interface TableOutput {
  title?: string
  columns: string[]
  rows: Record<string, unknown>[]
  note?: string
  formula?: string
}

function parseTable(stdout: string): TableOutput | null {
  try {
    const data: unknown = JSON.parse(stdout)
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>
      if (Array.isArray(record.columns) && Array.isArray(record.rows)) {
        return {
          title: typeof record.title === 'string' ? record.title : undefined,
          columns: record.columns.map((column) => String(column)),
          rows: record.rows.filter(
            (row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object',
          ),
          note: typeof record.note === 'string' ? record.note : undefined,
          formula: typeof record.formula === 'string' ? record.formula : undefined,
        }
      }
    }
  } catch {
    return null
  }
  return null
}

function cellText(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ')
  if (value && typeof value === 'object') return JSON.stringify(value)
  return String(value ?? '—')
}

function numericColumn(table: TableOutput): string | null {
  for (const column of table.columns.slice(1)) {
    const values = table.rows.map((row) => row[column])
    if (
      values.length > 1 &&
      values.every((value) => typeof value === 'number' && Number.isFinite(value)) &&
      values.some((value) => (value as number) > 0)
    ) {
      return column
    }
  }
  return null
}

function OutputView({ result }: { result: ExperimentRunResponse }) {
  const table = parseTable(result.stdout)
  const barColumn = table ? numericColumn(table) : null
  const barMax = barColumn && table
    ? Math.max(...table.rows.map((row) => Number(row[barColumn]) || 0), 1)
    : 1

  return (
    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`rounded-full px-2 py-0.5 font-medium ${
            result.status === 'passed'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
          }`}
        >
          {result.status === 'passed' ? '运行成功' : result.status} · exit {result.exit_code}
        </span>
        <span className="text-slate-500">
          {result.duration_ms} ms · {formatDate(result.created_at)}
        </span>
      </div>

      {table ? (
        <div className="space-y-3">
          <div className="font-medium">{table.title}</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  {table.columns.map((column) => (
                    <th key={column} className="py-1.5 pr-3 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, index) => (
                  <tr
                    key={index}
                    className="border-b border-slate-100 last:border-0 dark:border-slate-800"
                  >
                    {table.columns.map((column) => (
                      <td key={column} className="py-1.5 pr-3">
                        {cellText(row[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {barColumn && (
            <div className="space-y-1.5">
              <div className="text-xs text-slate-500">图表 · {barColumn}</div>
              {table.rows.map((row, index) => {
                const value = Number(row[barColumn]) || 0
                return (
                  <div key={index} className="flex items-center gap-2 text-xs">
                    <span className="w-32 shrink-0 truncate text-slate-500">
                      {cellText(row[table.columns[0]])}
                    </span>
                    <div className="h-3 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded bg-sky-500"
                        style={{ width: `${(value / barMax) * 100}%` }}
                      />
                    </div>
                    <span className="w-16 text-right tabular-nums">{value}</span>
                  </div>
                )
              })}
            </div>
          )}
          {table.formula && <div className="font-mono text-[11px] text-slate-500">{table.formula}</div>}
          {table.note && <div className="text-xs text-slate-500">{table.note}</div>}
        </div>
      ) : (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-slate-100">
          {result.stdout || '（无 stdout）'}
        </pre>
      )}
      {result.stderr.trim() && (
        <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-red-950 p-3 text-xs text-red-200">
          {result.stderr}
        </pre>
      )}
    </div>
  )
}

export function ExperimentsPage() {
  const queryClient = useQueryClient()
  const [running, setRunning] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, ExperimentRunResponse>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { data, isLoading, error } = useQuery<{ items: ExperimentItem[]; total: number }>({
    queryKey: ['experiments'],
    queryFn: () => apiGet('/api/experiments'),
  })

  async function runExperiment(id: string) {
    setRunning(id)
    setErrors((current) => ({ ...current, [id]: '' }))
    try {
      const result = await apiPost<ExperimentRunResponse>(`/api/experiments/${id}/run`)
      setResults((current) => ({ ...current, [id]: result }))
      void queryClient.invalidateQueries({ queryKey: ['experiments'] })
    } catch (caught) {
      setErrors((current) => ({
        ...current,
        [id]: caught instanceof Error ? caught.message : '运行失败',
      }))
    } finally {
      setRunning(null)
    }
  }

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载实验列表…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div className="text-sm">
        <Link to="/labs" className="text-slate-500 hover:text-sky-600">
          ← 实验室
        </Link>
      </div>
      <header>
        <h1 className="text-2xl font-bold">MiniMind 风格 CPU 实验台</h1>
        <p className="mt-1 text-sm text-slate-500">
          白名单命令运行本地脚本；结果记录在 SQLite，stdout 为 JSON 时自动渲染表格与图形。
        </p>
      </header>

      {data.items.map((experiment) => (
        <section
          key={experiment.id}
          className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{experiment.title}</h2>
                {experiment.passed && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                    已成功运行
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {experiment.description}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                {experiment.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                    #{tag}
                  </span>
                ))}
                {experiment.source && (
                  <a
                    href={experiment.source}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-600 underline"
                  >
                    来源链接
                  </a>
                )}
                <span>超时 {experiment.timeout}s</span>
                {experiment.last_run && (
                  <span>
                    最近：{experiment.last_run.status} · {experiment.last_run.duration_ms} ms ·{' '}
                    {formatDate(experiment.last_run.created_at)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={running === experiment.id}
              onClick={() => void runExperiment(experiment.id)}
              className="shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {running === experiment.id ? '运行中…' : '运行实验'}
            </button>
          </div>
          {errors[experiment.id] && (
            <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
              {errors[experiment.id]}
            </div>
          )}
          {results[experiment.id] && <OutputView result={results[experiment.id]} />}
        </section>
      ))}
    </div>
  )
}
