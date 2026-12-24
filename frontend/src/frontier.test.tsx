import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FrontierPage } from './pages/FrontierPage'
import type { FrontierEntry, FrontierListResponse, FrontierSubscription } from './types'

const mla: FrontierEntry = {
  id: 'deepseek-v2-mla',
  title: 'DeepSeek-V2：MLA 多头潜在注意力与 MoE',
  date: '2024-05-07',
  category: 'architecture',
  category_name: '架构',
  source_type: 'paper',
  source_url: 'https://arxiv.org/abs/2405.04434',
  additional_sources: ['https://github.com/deepseek-ai/DeepSeek-V2'],
  summary: '用低秩 latent 压缩 K/V 并解耦 RoPE key，同时配合 MoE 降低成本。',
  why_it_matters: 'MLA 代表压缩 KV 缓存的另一条路线。',
  interview_angle: 'MLA 如何计算 KV Cache？和 GQA 有什么区别？',
  interview_relevance: 5,
  linked_units: ['attn-02-multihead', 'infer-01-kv-sampling'],
  linked_units_info: [
    { id: 'attn-02-multihead', slug: 'attn-02-multihead', title: '多头注意力与因果掩码' },
    { id: 'infer-01-kv-sampling', slug: 'infer-01-kv-sampling', title: '自回归推理与 KV Cache' },
  ],
  tags: ['mla', 'kv-cache', 'moe'],
  status: 'verified',
  verified_at: '2026-12-24',
  added_by: 'curated',
  read: false,
  saved: false,
  read_at: null,
  saved_at: null,
}

const react: FrontierEntry = {
  ...mla,
  id: 'react-agent',
  title: 'ReAct：推理与行动交织的 Agent 范式',
  date: '2022-10-06',
  category: 'agent',
  category_name: 'Agent',
  source_url: 'https://arxiv.org/abs/2210.03629',
  additional_sources: [],
  summary: '在 Thought → Action → Observation 循环中交替推理与调用工具。',
  why_it_matters: '几乎所有 Agent Loop 都会引用 ReAct。',
  interview_angle: 'ReAct 与 Plan-and-Execute 的区别？如何防止死循环？',
  interview_relevance: 5,
  linked_units: ['train-02-sft-lora'],
  linked_units_info: [
    { id: 'train-02-sft-lora', slug: 'train-02-sft-lora', title: 'SFT 与 LoRA 指令微调' },
  ],
  tags: ['agent', 'react', 'loop'],
}

const entries = [mla, react]

function listResponse(items: FrontierEntry[]): FrontierListResponse {
  return {
    items,
    total: items.length,
    categories: [
      { id: 'architecture', name: '架构', count: 1 },
      { id: 'agent', name: 'Agent', count: 1 },
    ],
    stats: { verified: 2, draft: 1, deprecated: 0, read: 0, saved: 0 },
  }
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), 'http://localhost')
  const method = init?.method ?? 'GET'
  if (url.pathname === '/api/frontier' && method === 'GET') {
    const category = url.searchParams.get('category')
    const q = (url.searchParams.get('q') ?? '').toLowerCase()
    let items = entries
    if (category) items = items.filter((entry) => entry.category === category)
    if (q) {
      items = items.filter((entry) =>
        [entry.title, entry.summary, entry.why_it_matters].join(' ').toLowerCase().includes(q),
      )
    }
    return json(listResponse(items))
  }
  const progressMatch = url.pathname.match(/^\/api\/frontier\/([^/]+)\/read$/)
  if (progressMatch && method === 'POST') {
    const entry = entries.find((item) => item.id === progressMatch[1]) ?? mla
    const body = JSON.parse(String(init?.body ?? '{}')) as { read?: boolean; saved?: boolean }
    return json({
      ...entry,
      read: body.read ?? entry.read,
      saved: body.saved ?? entry.saved,
    })
  }
  const detailMatch = url.pathname.match(/^\/api\/frontier\/([^/]+)$/)
  if (detailMatch && method === 'GET') {
    const entry = entries.find((item) => item.id === detailMatch[1])
    if (!entry) return json({ detail: 'not found' })
    return json({
      ...entry,
      related: entry.id === 'deepseek-v2-mla' ? [react] : [mla],
    })
  }
  return json({ detail: 'not found' })
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/frontier']}>
        <FrontierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('FrontierPage', () => {
  it('renders list, auto-opens first entry detail, and persists read/save state', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: '前沿雷达' })).toBeInTheDocument()
    expect(await screen.findByText('为什么值得关注')).toBeInTheDocument()
    expect(screen.getByText('MLA 代表压缩 KV 缓存的另一条路线。')).toBeInTheDocument()
    expect(screen.getByText('MLA 如何计算 KV Cache？和 GQA 有什么区别？')).toBeInTheDocument()
    expect(screen.getByText('5/5')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /多头注意力与因果掩码/ })).toHaveAttribute(
      'href',
      '/units/attn-02-multihead',
    )
    expect(screen.getByRole('link', { name: /查看原始来源/ })).toHaveAttribute(
      'href',
      'https://arxiv.org/abs/2405.04434',
    )

    fireEvent.click(screen.getByRole('button', { name: '标记已读' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).includes('/deepseek-v2-mla/read') && init?.method === 'POST',
      )
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ read: true })
    })
    expect(await screen.findByRole('button', { name: '已读' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '收藏' }))
    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(
        ([url, init]) => String(url).includes('/deepseek-v2-mla/read') && init?.method === 'POST',
      )
      const last = calls[calls.length - 1]
      expect(JSON.parse(String(last?.[1]?.body))).toEqual({ saved: true })
    })
    expect(await screen.findByRole('button', { name: '已收藏' })).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: /ReAct：推理与行动交织/ })[0])
    expect(await screen.findByText('ReAct 与 Plan-and-Execute 的区别？如何防止死循环？')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /SFT 与 LoRA 指令微调/ })).toHaveAttribute(
      'href',
      '/units/train-02-sft-lora',
    )
  })

  it('filters by category and supports search reset', async () => {
    renderPage()
    await screen.findByRole('button', { name: /DeepSeek-V2/ })

    fireEvent.click(screen.getByRole('button', { name: '方向 Agent' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('category=agent'))
      expect(call).toBeTruthy()
    })
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /DeepSeek-V2/ })).not.toBeInTheDocument()
    })
    expect(
      screen.getAllByRole('button', { name: /ReAct：推理与行动交织/ }).length,
    ).toBeGreaterThan(0)

    fireEvent.change(screen.getByLabelText('搜索前沿'), { target: { value: '不存在的词' } })
    expect(
      await screen.findByText('没有符合当前筛选条件的前沿条目'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: '重置筛选' })[0])
    expect(await screen.findByRole('button', { name: /DeepSeek-V2/ })).toBeInTheDocument()
    expect(screen.getByLabelText('搜索前沿')).toHaveValue('')
  })

  it('adds a keyword subscription, refreshes latest papers, and toggles/deletes it', async () => {
    const dynamicEntry: FrontierEntry = {
      ...mla,
      id: 'arxiv:2612.00001',
      title: 'Fast Speculative Decoding for Small Models',
      date: '2026-12-20',
      category: 'inference',
      category_name: '推理',
      summary: '自动摘要：用轻量 draft 模型加速小模型推理。',
      why_it_matters: '由订阅关键词「speculative decoding」自动检索自 arXiv。',
      interview_angle: '围绕 speculative decoding：草稿模型如何影响接受率？',
      linked_units: [],
      linked_units_info: [],
      tags: ['speculative decoding', 'arxiv'],
      status: 'live',
      origin: 'discovered',
      subscription_id: 'sub-1',
      external_id: '2612.00001',
      keyword: 'speculative decoding',
      authors: ['Researcher A'],
      source_url: 'https://arxiv.org/abs/2612.00001',
      fetched_at: '2026-12-24T09:00:00+00:00',
    }
    let subs: FrontierSubscription[] = []
    let fetched = false
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      const method = init?.method ?? 'GET'
      if (url.pathname === '/api/frontier/subscriptions' && method === 'GET') {
        return json({
          items: subs,
          total: subs.length,
          scheduler_enabled: true,
          scheduler_interval_seconds: 60,
        })
      }
      if (url.pathname === '/api/frontier/subscriptions' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          keyword: string
          sources: string[]
          interval_minutes: number
          max_results: number
        }
        const created: FrontierSubscription = {
          id: 'sub-1',
          keyword: body.keyword,
          sources: body.sources,
          interval_minutes: body.interval_minutes,
          max_results: body.max_results,
          enabled: true,
          last_run_at: null,
          last_status: null,
          last_error: null,
          last_fetched_count: 0,
          next_run_at: '2026-12-24T10:00:00+00:00',
          due: true,
          created_at: '2026-12-24T09:00:00+00:00',
          updated_at: '2026-12-24T09:00:00+00:00',
        }
        subs = [created]
        return json(created)
      }
      if (url.pathname === '/api/frontier/subscriptions/sub-1/refresh' && method === 'POST') {
        fetched = true
        subs = [
          {
            ...subs[0],
            last_run_at: '2026-12-24T09:01:00+00:00',
            last_status: 'ok',
            last_fetched_count: 1,
            next_run_at: '2026-12-24T15:01:00+00:00',
            due: false,
          },
        ]
        return json({
          subscription: subs[0],
          fetched_count: 1,
          new_count: 1,
          errors: [],
        })
      }
      if (url.pathname === '/api/frontier/subscriptions/sub-1' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { enabled?: boolean }
        subs = subs.map((sub) => ({ ...sub, enabled: body.enabled ?? sub.enabled }))
        return json(subs[0])
      }
      if (url.pathname === '/api/frontier/subscriptions/sub-1' && method === 'DELETE') {
        subs = []
        return json({ deleted: true, id: 'sub-1' })
      }
      if (url.pathname === '/api/frontier' && method === 'GET') {
        return json(listResponse(fetched ? [dynamicEntry, ...entries] : [...entries]))
      }
      if (url.pathname === '/api/frontier/arxiv:2612.00001' && method === 'GET') {
        return json({ ...dynamicEntry, related: [] })
      }
      const detailMatch = url.pathname.match(/^\/api\/frontier\/([^/]+)$/)
      if (detailMatch && method === 'GET') {
        const entry = entries.find((item) => item.id === detailMatch[1])
        if (entry) return json({ ...entry, related: [] })
      }
      return json({ detail: 'not found' })
    })

    renderPage()
    await screen.findByText('为什么值得关注')
    expect(screen.getByText('后台定时调度已启用')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('订阅关键词'), {
      target: { value: 'speculative decoding' },
    })
    fireEvent.change(screen.getByLabelText('刷新间隔'), { target: { value: '720' } })
    fireEvent.click(screen.getByLabelText('Hacker News'))
    fireEvent.click(screen.getByRole('button', { name: /添加并刷新/ }))

    await waitFor(() => {
      const createCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/api/frontier/subscriptions') && init?.method === 'POST',
      )
      expect(JSON.parse(String(createCall?.[1]?.body))).toEqual({
        keyword: 'speculative decoding',
        sources: ['arxiv', 'hackernews'],
        interval_minutes: 720,
        max_results: 6,
      })
    })
    await waitFor(() => {
      const refreshCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/frontier/subscriptions/sub-1/refresh') &&
          init?.method === 'POST',
      )
      expect(refreshCall).toBeTruthy()
    })
    expect(
      await screen.findByText('已刷新「speculative decoding」：获取 1 条（新增 1 条）'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /Fast Speculative Decoding for Small Models/ }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('自动检索').length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: '暂停订阅 speculative decoding' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '暂停订阅 speculative decoding' }))
    await waitFor(() => {
      const patchCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/frontier/subscriptions/sub-1') &&
          init?.method === 'PATCH',
      )
      expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ enabled: false })
    })
    expect(
      await screen.findByRole('button', { name: '启用订阅 speculative decoding' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '删除订阅 speculative decoding' }))
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/frontier/subscriptions/sub-1') &&
          init?.method === 'DELETE',
      )
      expect(deleteCall).toBeTruthy()
    })
  })
})
