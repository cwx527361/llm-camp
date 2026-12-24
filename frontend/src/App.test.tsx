import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { DashboardData, UnitSummary } from './types'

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

const unitBase = {
  track: 'tool',
  stage: 1,
  order: 1,
  summary: '从 logits 到概率分布',
  est_minutes: 30,
  difficulty: 2,
  exam_relevance: 4,
  tags: ['attention'],
  prerequisites: [],
  objectives: [],
  progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
}

const availableUnit: UnitSummary = {
  ...unitBase,
  id: 'attn-01-softmax',
  slug: 'attention-01-softmax',
  title: 'Softmax 与注意力分数',
  state: 'available',
}

const lockedUnit: UnitSummary = {
  ...unitBase,
  id: 'arch-01-gqa',
  slug: 'arch-01-gqa',
  track: 'principle',
  stage: 2,
  title: 'GQA：用更少的 KV 头换更大的吞吐',
  summary: 'MHA / MQA / GQA / MLA 的取舍',
  est_minutes: 40,
  difficulty: 4,
  exam_relevance: 5,
  tags: ['gqa'],
  prerequisites: ['attn-01-softmax'],
  state: 'locked',
}

const curriculum = {
  version: 1,
  updated_at: '2026-12-23',
  title: '从 Transformer 到大模型训练',
  subtitle: '以 MiniMind 为实践主线，从注意力基础走到预训练与对齐。',
  estimated_weeks: 10,
  how_to_use: ['按顺序推进，每个模组完成测验与 MiniMind 实践。'],
  stages: [
    {
      id: 'foundation',
      order: 1,
      icon: 'blocks',
      title: '基础与 Transformer 直觉',
      short_title: 'Transformer 基础',
      goal: '建立张量、分词与注意力直觉。',
      outcomes: ['能推导缩放点积注意力'],
      est_weeks: 2,
      progress: {
        total_units: 1,
        completed_units: 0,
        total_lessons: 0,
        completed_lessons: 0,
        total_items: 1,
        completed_items: 0,
        percent: 0,
        state: 'not_started',
      },
      modules: [
        {
          id: 'm03-softmax-attention',
          kind: 'core',
          title: 'Softmax 与缩放点积注意力',
          summary: '从 logits 到 QKV 注意力。',
          est_minutes: 75,
          unit_ids: ['attn-01-softmax'],
          resource_ids: [],
          outcomes: ['能写出注意力公式'],
          practice: {
            title: '手写并可视化注意力',
            source: '本项目实验室',
            steps: ['完成 code-attention 测试'],
            acceptance: '全部测试通过',
          },
          units: [availableUnit, lockedUnit],
          resources: [],
          lesson: null,
          progress: {
            total_units: 1,
            completed_units: 0,
            total_lessons: 0,
            completed_lessons: 0,
            total_items: 1,
            completed_items: 0,
            percent: 0,
            state: 'not_started',
          },
          learning_mode: 'deep-unit',
        },
      ],
    },
  ],
  resources: [],
  plans: [
    {
      id: '10-week',
      title: '10 周系统路线',
      description: '默认学习节奏。',
      weeks: [
        {
          week: 1,
          stage_id: 'foundation',
          title: 'PyTorch 最小循环 + Tokenizer',
          focus: '先把训练循环和分词跑通。',
          unit_ids: [],
          resource_ids: [],
          lesson_ids: [],
          practice: '跑通 toy 训练循环。',
          checkpoint: '能解释张量 shape。',
          stage: {
            id: 'foundation',
            title: '基础与 Transformer 直觉',
            short_title: 'Transformer 基础',
            icon: 'blocks',
            order: 1,
          },
          units: [],
          resources: [],
          lessons: [],
        },
      ],
    },
  ],
  default_plan: '10-week',
  totals: {
    units: 2,
    completed_units: 0,
    lessons: 0,
    completed_lessons: 0,
    items: 2,
    completed_items: 0,
    stages: 1,
    modules: 1,
    resources: 0,
  },
}

function makeFetchMock() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/health')) {
      return { ok: true, json: async () => ({ status: 'ok', version: '0.1.0', db: 'ok' }) }
    }
    if (url.includes('/api/dashboard')) return { ok: true, json: async () => dashboard }
    if (url.includes('/api/curriculum')) return { ok: true, json: async () => curriculum }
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
    expect(screen.getAllByText('LLM Camp').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: '首页' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: '仪表盘' })).toHaveAttribute('href', '/dashboard')
    expect(screen.getByRole('link', { name: '学习空间' })).toHaveAttribute('href', '/spaces')
    expect(screen.getByRole('link', { name: '知识库' })).toHaveAttribute('href', '/knowledge')
    expect(screen.getByRole('link', { name: '实验室' })).toHaveAttribute('href', '/labs')
    expect(screen.getByRole('link', { name: 'AI 助教' })).toHaveAttribute('href', '/tutor')
    expect(screen.getByRole('link', { name: '设置' })).toHaveAttribute('href', '/settings')

    const studyGroup = screen.getByRole('button', { name: '学习与复习' })
    expect(studyGroup).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(studyGroup)
    expect(screen.getByRole('link', { name: '学习路线' })).toHaveAttribute('href', '/roadmap')
    expect(screen.getByRole('link', { name: '资源库' })).toHaveAttribute('href', '/resources')
    expect(screen.getByRole('link', { name: '错题本' })).toHaveAttribute('href', '/mistakes')
    expect(screen.getByRole('link', { name: '复习' })).toHaveAttribute('href', '/review')
    expect(screen.getByRole('link', { name: '单元' })).toHaveAttribute('href', '/units')

    const advancedGroup = screen.getByRole('button', { name: '面试与前沿' })
    expect(advancedGroup).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(advancedGroup)
    expect(screen.getByRole('link', { name: '模拟面试' })).toHaveAttribute('href', '/interview')
    expect(screen.getByRole('link', { name: '前沿雷达' })).toHaveAttribute('href', '/frontier')
  })

  it('toggles dark theme class', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: '切到深色' }))
    expect(document.documentElement).toHaveClass('dark')
  })

  it('renders today tasks from the dashboard API', async () => {
    renderApp('/dashboard')
    expect(await screen.findByText('Softmax 与注意力分数')).toBeInTheDocument()
    expect(await screen.findByText('连续学习 3 天')).toBeInTheDocument()
    expect(screen.getByText('7 天正确率')).toBeInTheDocument()
  })

  it('renders the redesigned curriculum roadmap with plan, modules and locked states', async () => {
    renderApp('/roadmap')
    expect(screen.getByRole('link', { name: '学习路线' })).toHaveAttribute('aria-current', 'page')
    expect(
      await screen.findByRole('heading', { name: '从 Transformer 到大模型训练' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Softmax 与缩放点积注意力' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('GQA：用更少的 KV 头换更大的吞吐')).toBeInTheDocument()
    expect(screen.getAllByText('可学习').length).toBeGreaterThan(0)
    expect(screen.getByText('待解锁')).toBeInTheDocument()
    expect(screen.getByText('待解锁').closest('a')).toBeNull()
    expect(screen.getByRole('button', { name: '10 周系统路线' })).toBeInTheDocument()
    expect(screen.getByText(/MiniMind 实践：手写并可视化注意力/)).toBeInTheDocument()
  })
})
