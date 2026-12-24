import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../../api'
import { Icon } from '../Icon'
import type { TutorStatus } from '../../types'

export function TutorStatusBar() {
  const { data, isLoading, error, refetch, isFetching } = useQuery<TutorStatus>({
    queryKey: ['tutor-status'],
    queryFn: () => apiGet('/api/tutor/status'),
    retry: false,
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        正在检查 LM Studio 连接…
      </div>
    )
  }
  if (error || !data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        <span>AI 助教状态不可用；学习、复习和测验仍可正常使用。</span>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded border border-current px-2 py-0.5 text-xs"
        >
          重试
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {data.is_local ? null : (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <span className="inline-flex items-start gap-1.5">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            <span>
              当前 LLM 端点不是本机地址（{data.base_url}）。提问内容会发送到该外部端点，请确认这是你信任的服务。
            </span>
          </span>
        </div>
      )}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
          data.connected
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
            : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
        }`}
      >
        <div>
          {data.connected ? (
            <>
              <span className="font-medium">AI 助教已连接</span>
              <span className="ml-2">
                模型 {data.selected_model ?? data.model}
                {data.models.length > 0 && ` · 共 ${data.models.length} 个可用`}
              </span>
            </>
          ) : (
            <>
              <span className="font-medium">LM Studio 未连接</span>
              <span className="ml-2">
                {data.error ?? '端点不可达'}。学习、复习、测验仍可正常使用。
              </span>
            </>
          )}
          <div className="mt-0.5 text-xs opacity-75">
            {data.base_url} · 本地 RAG 索引 {data.rag_chunks} 个片段
          </div>
        </div>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="rounded border border-current px-2.5 py-1 text-xs disabled:opacity-50"
        >
          {isFetching ? '检测中…' : '重新检测'}
        </button>
      </div>
    </div>
  )
}
