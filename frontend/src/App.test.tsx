import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { DashboardData, RoadmapResponse } from './types'

const dashboard: DashboardData = {
  date: '2026-12-22',
  today: {
    due_reviews: 2,
    next_unit: {
      id: 'attn-01-softmax',
      slug: 'attention-01-softmax',
      track: 'tool',
      stage: 1,
      order: 1,
      title: 'Softmax 与注意力分数',
      summary: '从 logits 到概率分布',
      est_minutes: 30,
      difficulty: 2,
      exam_relevance: 4,
      tags: ['attention'],
      prerequisites: [],
      objectives: [],
      progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
      state: 'available',
    },
    oral_question: {
      id: 'q-attn-01-004',
      unit_id: 'attn-01-softmax',
      unit_slug: 'attention-01-softmax',
      unit_title: 'Softmax 与注意力分数',
      stem_md: '讲清楚 softmax 的作用',
      difficulty: 3,
    },
    tutor_tasks: [],
  },
  streak_days: 3,
  accuracy: {
    d7: { total: 4, correct: 3, accuracy: 75 },
    d30: { total: 4, correct: 3, accuracy: 75 },
    all: { total: 4, correct: 3, accuracy: 75 },
  },
  radar: [
    { key: 'attention', label: '注意力', value: 75, attempts: 4, correct: 3 },
    { key: 'position', label: '位置编码', value: 0, attempts: 0, correct: 0 },
    { key: 'normalization', label: '归一化', value: 0, attempts: 0, correct: 0 },
    { key: 'training', label: '训练', value: 0, attempts: 0, correct: 0 },
    { key: 'inference', label: '推理', value: 0, attempts: 0, correct: 0 },
    { key: 'application', label: '应用工程', value: 0, attempts: 0, correct: 0 },
  ],
  weak_tags: [{ tag: 'softmax', attempts: 2, correct: 1, accuracy: 50 }],
  upcoming_due: [
    { date: '2026-12-22', label: '今天', count: 2 },
    { date: '2026-12-23', label: '周三', count: 0 },
  ],
  tracks: [{ track: 'tool', label: '工具线', total: 1, completed: 0, percent: 0 }],
  totals: {
    units: 1,
    units_completed: 0,
    units_available: 1,
    questions: 4,
    attempts: 4,
    open_mistakes: 1,
  },
}

const roadmap: RoadmapResponse = {
  tracks: [
    {
      track: 'tool',
      total: 1,
      completed: 0,
      percent: 0,
      units: [
        {
          id: 'attn-01-softmax',
          slug: 'attention-01-softmax',
          track: 'tool',
          stage: 1,
          order: 1,
          title: 'Softmax 与注意力分数',
          summary: '从 logits 到概率分布',
          est_minutes: 30,
          difficulty: 2,
          exam_relevance: 4,
          tags: ['attention'],
          prerequisites: [],
          objectives: [],
          progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
          state: 'available',
        },
      ],
    },
    {
      track: 'principle',
      total: 1,
      completed: 0,
      percent: 0,
      units: [
        {
          id: 'arch-01-gqa',
          slug: 'arch-01-gqa',
          track: 'principle',
          stage: 2,
          order: 1,
          title: 'GQA：用更少的 KV 头换更大的吞吐',
          summary: 'MHA / MQA / GQA / MLA 的取舍',
          est_minutes: 40,
          difficulty: 4,
          exam_relevance: 5,
          tags: ['gqa'],
          prerequisites: ['attn-01-softmax'],
          objectives: [],
          progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
          state: 'locked',
        },
      ],
    },
  ],
  total: 2,
  completed: 0,
}

function makeFetchMock() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/health')) {
      return { ok: true, json: async () => ({ status: 'ok', version: '0.1.0', db: 'ok' }) }
    }
    if (url.includes('/api/dashboard')) return { ok: true, json: async () => dashboard }
    if (url.includes('/api/roadmap')) return { ok: true, json: async () => roadmap }
    return { ok: true, json: async () => ({ items: [], total: 0 }) }
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', makeFetchMock())
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

function renderApp(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('App shell', () => {
  it('renders navigation and title', () => {
    renderApp()
    expect(screen.getAllByText('llm-camp').length).toBeGreaterThan(0)
    expect(screen.getByText('学习地图')).toBeInTheDocument()
    expect(screen.getByText('错题本')).toBeInTheDocument()
    expect(screen.getByText('设置')).toBeInTheDocument()
  })

  it('toggles dark theme class', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: '切到深色' }))
    expect(document.documentElement).toHaveClass('dark')
  })

  it('renders today tasks from the dashboard API', async () => {
    renderApp('/')
    expect(await screen.findByText('Softmax 与注意力分数')).toBeInTheDocument()
    expect(await screen.findByText('🔥 连续学习 3 天')).toBeInTheDocument()
    expect(screen.getByText('7 天正确率')).toBeInTheDocument()
  })

  it('renders roadmap tracks with locked and available states', async () => {
    renderApp('/roadmap')
    expect(await screen.findByText('GQA：用更少的 KV 头换更大的吞吐')).toBeInTheDocument()
    expect(screen.getAllByText('可学习').length).toBeGreaterThan(0)
    expect(screen.getByText('待解锁')).toBeInTheDocument()
    expect(screen.getByText('待解锁').closest('a')).toBeNull()
  })
})
