import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet, apiPut } from '../api'
import { Icon } from '../components/Icon'
import type { TutorStatus } from '../types'

interface SettingsData {
  llm_base_url: string
  llm_model: string
  theme: string
  locale: string
}

function isLocalEndpoint(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase()
    return ['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(host)
  } catch {
    return true
  }
}

function SettingsForm({ initial }: { initial: SettingsData }) {
  const queryClient = useQueryClient()
  const [baseUrl, setBaseUrl] = useState(initial.llm_base_url)
  const [model, setModel] = useState(initial.llm_model)
  const [saved, setSaved] = useState(false)
  const [status, setStatus] = useState<TutorStatus | null>(null)
  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () =>
      apiPut<SettingsData>('/api/settings', {
        llm_base_url: baseUrl.trim(),
        llm_model: model.trim(),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['settings'], result)
      setSaved(true)
      setStatus(null)
      setTestError(null)
    },
  })

  async function testConnection() {
    setTesting(true)
    setTestError(null)
    setStatus(null)
    try {
      const result = await apiGet<TutorStatus>('/api/tutor/status')
      setStatus(result)
      void queryClient.invalidateQueries({ queryKey: ['tutor-status'] })
    } catch (caught) {
      setTestError(caught instanceof Error ? caught.message : '连接测试失败')
    } finally {
      setTesting(false)
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(false)
        mutation.mutate()
      }}
    >
      <div>
        <label htmlFor="llm-base-url" className="text-sm font-medium">
          LM Studio 端点
        </label>
        <input
          id="llm-base-url"
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          placeholder="http://localhost:1234/v1"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
        />
        <p className="mt-1 text-xs text-slate-500">
          默认 http://localhost:1234/v1。仅保存在本机 SQLite，不发送到云端。
        </p>
        {!isLocalEndpoint(baseUrl) && (
          <div className="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            <span className="inline-flex items-start gap-1.5">
              <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
              <span>当前端点不是 localhost。保存后，AI 助教会把你的提问与检索上下文发送到这个外部地址。</span>
            </span>
          </div>
        )}
      </div>
      <div>
        <label htmlFor="llm-model" className="text-sm font-medium">
          模型名
        </label>
        <input
          id="llm-model"
          value={model}
          onChange={(event) => setModel(event.target.value)}
          placeholder="auto"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
        />
        <p className="mt-1 text-xs text-slate-500">
          auto 表示后续从 /v1/models 自动发现第一个对话模型。
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={mutation.isPending || !baseUrl.trim() || !model.trim()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
        >
          {mutation.isPending ? '保存中…' : '保存设置'}
        </button>
        {saved && <span className="text-sm text-emerald-600 dark:text-emerald-400">已保存</span>}
        {mutation.error && (
          <span className="text-sm text-red-600 dark:text-red-400">
            保存失败：{mutation.error.message}
          </span>
        )}
      </div>
      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={testing}
            onClick={() => void testConnection()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {testing ? '测试中…（最多 3 秒）' : '测试已保存的连接'}
          </button>
          <span className="text-xs text-slate-500">测试使用已保存的设置</span>
        </div>
        {testError && (
          <div className="mt-2 text-sm text-red-600 dark:text-red-400">测试失败：{testError}</div>
        )}
        {status && (
          <div
            className={`mt-2 rounded-lg border px-3 py-2 text-sm ${
              status.connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
            }`}
          >
            {status.connected ? (
              <>
                已连接 · {status.models.length} 个模型可用
                {status.models.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {status.models.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setModel(name)}
                        className={`rounded-full border px-2 py-0.5 text-xs ${
                          model === name
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : 'border-emerald-300 hover:bg-emerald-100 dark:border-emerald-800 dark:hover:bg-emerald-900'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>未连接：{status.error}</>
            )}
          </div>
        )}
      </div>
    </form>
  )
}

export function SettingsPage() {
  const { data, isLoading, error } = useQuery<SettingsData>({
    queryKey: ['settings'],
    queryFn: () => apiGet('/api/settings'),
  })

  if (isLoading) return <div className="p-8 text-sm text-slate-500">正在加载设置…</div>
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600 dark:text-red-400">
        加载失败：{error instanceof Error ? error.message : '未知错误'}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold">设置</h1>
        <p className="mt-1 text-sm text-slate-500">本地配置 · 当前语言 {data.locale}</p>
      </header>
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-lg font-semibold">AI 助教连接（LM Studio）</h2>
        <SettingsForm key={`${data.llm_base_url}-${data.llm_model}`} initial={data} />
      </section>
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
        所有学习数据与设置都保存在本机 data/ 目录。AI 相关功能为可选：未运行 LM Studio 时，学习路线、答题、复习和仪表盘仍可正常使用。
      </section>
    </div>
  )
}
