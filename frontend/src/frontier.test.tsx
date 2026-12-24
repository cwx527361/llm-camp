import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FrontierPage } from './pages/FrontierPage'
import type { FrontierEntry, FrontierListResponse } from './types'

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
})
