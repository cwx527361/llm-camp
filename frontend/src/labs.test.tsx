import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SoftmaxTemperatureLab } from './components/visuals/SoftmaxTemperatureLab'
import { ExperimentsPage } from './pages/ExperimentsPage'
import { LabsPage } from './pages/LabsPage'
import type { ExperimentItem, LabItem } from './types'

const labs: LabItem[] = [
  {
    id: 'softmax-temperature',
    unit_id: 'attn-01-softmax',
    type: 'visual',
    title: 'Softmax 温度实验室',
    description: '调节温度观察概率',
    entry: 'visual/softmax-temperature',
    tags: ['softmax'],
    difficulty: 2,
    est_minutes: 10,
    task: '将温度调到 0.5',
    passed: true,
    last_run: null,
  },
  {
    id: 'code-softmax',
    unit_id: 'attn-01-softmax',
    type: 'code',
    title: '手写数值稳定 Softmax',
    description: '实现 softmax',
    entry: 'code/code-softmax',
    tags: ['python'],
    difficulty: 2,
    est_minutes: 15,
    passed: false,
    last_run: null,
  },
]

const experiments: ExperimentItem[] = [
  {
    id: 'exp-softmax-stability',
    title: '数值稳定 Softmax 对照',
    description: '比较 naive 与 stable',
    source: 'https://transformers.run/c1/attention/',
    tags: ['softmax'],
    timeout: 10,
    passed: false,
    last_run: null,
  },
]

const experimentResult = {
  exp_id: 'exp-softmax-stability',
  run_id: 7,
  created_at: '2026-12-22T10:00:00+00:00',
  passed: true,
  status: 'passed',
  exit_code: 0,
  duration_ms: 42,
  stderr: '',
  stdout: JSON.stringify({
    title: '数值稳定 Softmax 对照',
    columns: ['方法', '是否有限'],
    rows: [
      { 方法: '直接 exp', 是否有限: '否' },
      { 方法: 'exp(x - max)', 是否有限: '是' },
    ],
    note: '减去最大值避免溢出',
  }),
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url.includes('/api/experiments/') && url.includes('/run') && method === 'POST') {
    return json(experimentResult)
  }
  if (url.includes('/api/experiments')) return json({ items: experiments, total: experiments.length })
  if (url.includes('/api/labs')) return json({ items: labs, total: labs.length })
  return json({})
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function withClient(children: ReactNode, path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('labs frontend', () => {
  it('lists visual labs, code labs, and experiments', async () => {
    withClient(<LabsPage />)
    expect(await screen.findByText('Softmax 温度实验室')).toBeInTheDocument()
    expect(screen.getByText('手写数值稳定 Softmax')).toBeInTheDocument()
    expect(screen.getByText('数值稳定 Softmax 对照')).toBeInTheDocument()
    expect(screen.getByText('已通过 1/3')).toBeInTheDocument()
  })

  it('completes a visual lab task when parameters satisfy the goal', async () => {
    const onComplete = vi.fn(async () => {})
    render(
      <SoftmaxTemperatureLab
        task="将温度调到 0.5，使最高概率超过 0.65。"
        passed={false}
        onComplete={onComplete}
      />,
    )
    fireEvent.change(screen.getByLabelText(/温度 τ/), { target: { value: '0.5' } })
    fireEvent.click(screen.getByRole('button', { name: '验证任务' }))
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(screen.getByText('任务完成 ✅')).toBeInTheDocument()
  })

  it('does not complete a visual lab before satisfying the task', async () => {
    const onComplete = vi.fn(async () => {})
    render(
      <SoftmaxTemperatureLab
        task="将温度调到 0.5，使最高概率超过 0.65。"
        passed={false}
        onComplete={onComplete}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '验证任务' }))
    expect(await screen.findByText(/还没达到目标条件/)).toBeInTheDocument()
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('runs an experiment and renders its JSON stdout as a table', async () => {
    withClient(<ExperimentsPage />)
    expect(await screen.findByText('数值稳定 Softmax 对照')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '运行实验' }))
    expect(await screen.findByText(/运行成功/)).toBeInTheDocument()
    expect(screen.getByText('直接 exp')).toBeInTheDocument()
    expect(screen.getByText('减去最大值避免溢出')).toBeInTheDocument()
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/experiments/exp-softmax-stability/run'))
    expect(call?.[1]?.method).toBe('POST')
  })
})
