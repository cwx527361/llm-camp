import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet, apiPut } from '../api'

interface SettingsData {
  llm_base_url: string
  llm_model: string
  theme: string
  locale: string
}

function SettingsForm({ initial }: { initial: SettingsData }) {
  const queryClient = useQueryClient()
  const [baseUrl, setBaseUrl] = useState(initial.llm_base_url)
  const [model, setModel] = useState(initial.llm_model)
  const [saved, setSaved] = useState(false)
  const mutation = useMutation({
    mutationFn: () =>
      apiPut<SettingsData>('/api/settings', {
        llm_base_url: baseUrl.trim(),
        llm_model: model.trim(),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['settings'], result)
      setSaved(true)
    },
  })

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
        所有学习数据与设置都保存在本机 data/ 目录。AI 相关功能为可选：未运行 LM Studio 时，学习地图、答题、复习和仪表盘仍可正常使用。
      </section>
    </div>
  )
}
