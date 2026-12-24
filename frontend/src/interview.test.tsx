import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InterviewPage } from './pages/InterviewPage'
import { InterviewReportPage } from './pages/InterviewReportPage'
import { InterviewRoomPage } from './pages/InterviewRoomPage'
import type {
  InterviewHistoryResponse,
  InterviewItemState,
  InterviewMeta,
  InterviewReport,
  InterviewSessionState,
} from './types'

const objectiveItem: InterviewItemState = {
  position: 0,
  item_type: 'objective',
  ref_id: 'q-softmax',
  prompt_md: '为什么 softmax 要减最大值？',
  difficulty: 2,
  tags: ['softmax'],
  time_limit_sec: 60,
  answered: false,
  timed_out: false,
  score: null,
  correct: null,
  self_rating: null,
  payload: { type: 'single', options: ['直接 exp', '先减最大值'] },
}

const answeredObjective: InterviewItemState = {
  ...objectiveItem,
  answered: true,
  score: 100,
  correct: true,
  response: 'B',
  feedback_md: '回答正确。',
  dimensions: { 基础知识: 100 },
  payload: {
    ...objectiveItem.payload,
    answer: 'B',
    explanation_md: '减去最大值利用平移不变性。',
  },
}

function sessionWith(
  item: InterviewItemState,
  overrides: Partial<InterviewSessionState> = {},
): InterviewSessionState {
  return {
    id: 'sess-1',
    mode: 'rapid',
    mode_name: '快问快答',
    status: 'in_progress',
    config: {},
    current_index: item.position,
    total_items: 1,
    answered_count: item.answered ? 1 : 0,
    total_score: item.answered ? item.score : null,
    created_at: '2026-12-24T08:00:00+00:00',
    started_at: '2026-12-24T08:00:00+00:00',
    completed_at: null,
    current_item: item,
    items: [
      {
        position: 0,
        item_type: item.item_type,
        prompt_md: item.prompt_md,
        answered: item.answered,
        score: item.score,
        timed_out: item.timed_out,
      },
    ],
    ...overrides,
  }
}

const meta: InterviewMeta = {
  version: 1,
  updated_at: '2026-12-24',
  modes: [
    {
      id: 'rapid',
      name: '快问快答',
      icon: 'zap',
      description: '从题库随机抽题，限时作答。',
      outcome: '检验基础是否记牢。',
      item_count: 8,
      time_per_item_sec: 60,
      duration_minutes: 8,
    },
    {
      id: 'oral',
      name: '口述题',
      icon: 'chat',
      description: '用 60–90 秒口述核心原理。',
      outcome: '训练结构化表达。',
      item_count: 4,
      time_per_item_sec: 90,
      duration_minutes: 8,
    },
  ],
  preset_counts: { project: 3, system: 3 },
}

const history: InterviewHistoryResponse = {
  total: 2,
  items: [
    {
      id: 'done-1',
      mode: 'rapid',
      mode_name: '快问快答',
      status: 'completed',
      total_items: 8,
      answered_count: 8,
      total_score: 85,
      created_at: '2026-12-24T08:00:00+00:00',
      completed_at: '2026-12-24T08:10:00+00:00',
    },
    {
      id: 'running-1',
      mode: 'oral',
      mode_name: '口述题',
      status: 'in_progress',
      total_items: 4,
      answered_count: 2,
      total_score: null,
      created_at: '2026-12-24T09:00:00+00:00',
      completed_at: null,
    },
  ],
}

const report: InterviewReport = {
  id: 'done-1',
  mode: 'rapid',
  mode_name: '快问快答',
  status: 'completed',
  total_score: 85,
  total_items: 2,
  answered_count: 2,
  duration_sec: 125,
  started_at: '2026-12-24T08:00:00+00:00',
  completed_at: '2026-12-24T08:02:05+00:00',
  dimensions: [{ dimension: '基础知识', score: 85, max_score: 100, items_count: 2 }],
  weak_tags: [{ tag: 'softmax', count: 1 }],
  recommended_units: [
    {
      id: 'attn-01-softmax',
      slug: 'attention-01-softmax',
      title: 'Softmax 与注意力分数',
      summary: '从 logits 到概率分布',
    },
  ],
  items: [
    {
      ...answeredObjective,
      response: 'B',
      answered: true,
      timed_out: false,
      feedback: {
        feedback_md: '回答正确。',
        answer: 'B',
        explanation_md: '减去最大值利用平移不变性。',
        key_points: [],
        follow_ups: [],
      },
    },
    {
      position: 1,
      item_type: 'project',
      ref_id: 'proj-test',
      prompt_md: '请讲一次 SFT/LoRA 改造。',
      difficulty: 4,
      tags: ['lora'],
      time_limit_sec: 180,
      answered: true,
      timed_out: false,
      score: 80,
      correct: null,
      self_rating: 4,
      response: '先统一 chat template，再只对 assistant 部分计算 loss。',
      feedback_md: '自评 4/5（80 分）。',
      dimensions: { 项目深挖: 80 },
      payload: {
        key_points: ['只对 assistant 部分计算 loss'],
        follow_ups: [{ question: 'LoRA rank 越大越好吗？', hit_points: ['不是'] }],
        rubric_hint: '重点说明数据格式、mask 与评估闭环。',
      },
      feedback: {
        feedback_md: '自评 4/5（80 分）。',
        key_points: ['只对 assistant 部分计算 loss'],
        follow_ups: [{ question: 'LoRA rank 越大越好吗？', hit_points: ['不是'] }],
        rubric_hint: '重点说明数据格式、mask 与评估闭环。',
      },
    },
  ],
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url.includes('/api/interviews/meta')) return json(meta)
  if (url.includes('/api/interviews') && method === 'GET' && !url.match(/interviews\/[^/?]+$/)) {
    return json(history)
  }
  if (url.includes('/api/interviews') && method === 'POST' && url.endsWith('/api/interviews')) {
    return json(sessionWith(objectiveItem))
  }
  return json({})
})

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (url.includes('/api/interviews/meta')) return json(meta)
    if (url.includes('/api/interviews/done-1/report')) return json(report)
    if (url.includes('/api/interviews/sess-1/answers') && method === 'POST') {
      return json(sessionWith(answeredObjective))
    }
    if (url.includes('/api/interviews/sess-1/next') && method === 'POST') {
      return json(
        sessionWith(answeredObjective, {
          status: 'completed',
          total_score: 100,
          completed_at: '2026-12-24T08:02:00+00:00',
        }),
      )
    }
    if (url.includes('/api/interviews/sess-1') && method === 'GET') {
      return json(sessionWith(objectiveItem))
    }
    if (url.endsWith('/api/interviews') && method === 'POST') {
      return json(sessionWith(objectiveItem))
    }
    if (method === 'GET' && (url.includes('/api/interviews?') || url.endsWith('/api/interviews'))) {
      return json(history)
    }
    if (url.includes('/interview')) return json(sessionWith(objectiveItem))
    return json({})
  })
  vi.stubGlobal('fetch', fetchMock)
})

function renderWithQuery(ui: ReactNode, initialEntry = '/interview') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('InterviewPage', () => {
  it('lists modes and history and starts a session', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview" element={<InterviewPage />} />
        <Route path="/interview/:sessionId" element={<div>ROOM PAGE</div>} />
      </Routes>,
    )
    expect(await screen.findByRole('heading', { name: '模拟面试' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '快问快答' })).toBeInTheDocument()
    expect(screen.getAllByText('口述题').length).toBeGreaterThan(0)
    expect(screen.getAllByText('85 分').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: '查看报告 →' })).toHaveAttribute(
      'href',
      '/interview/done-1/report',
    )
    expect(screen.getByRole('link', { name: /继续作答/ })).toHaveAttribute(
      'href',
      '/interview/running-1',
    )

    const startButtons = screen.getAllByRole('button', { name: /开始模拟/ })
    fireEvent.click(startButtons[0])
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/api/interviews') && init?.method === 'POST',
      )
      expect(post).toBeTruthy()
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ mode: 'rapid' })
    })
    expect(await screen.findByText('ROOM PAGE')).toBeInTheDocument()
  })
})

describe('InterviewRoomPage', () => {
  it('answers an objective question, shows feedback, and completes', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview/:sessionId" element={<InterviewRoomPage />} />
        <Route path="/interview/:sessionId/report" element={<div>REPORT PAGE</div>} />
      </Routes>,
      '/interview/sess-1',
    )
    expect(await screen.findByText('为什么 softmax 要减最大值？')).toBeInTheDocument()
    expect(screen.getByText('第 1 / 1 题')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /先减最大值/ }))
    fireEvent.click(screen.getByRole('button', { name: '提交答案' }))

    expect(await screen.findByText('回答正确')).toBeInTheDocument()
    expect(screen.getByText(/减去最大值利用平移不变性/)).toBeInTheDocument()
    const answerCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes('/sess-1/answers') && init?.method === 'POST',
    )
    expect(answerCall).toBeTruthy()
    expect(JSON.parse(String(answerCall?.[1]?.body)).response).toBe('B')

    fireEvent.click(screen.getByRole('button', { name: '完成并查看报告 →' }))
    expect(await screen.findByText('REPORT PAGE')).toBeInTheDocument()
  })

  it('submits an oral answer with self rating and reveals reference points', async () => {
    const oralItem: InterviewItemState = {
      ...objectiveItem,
      item_type: 'oral',
      prompt_md: '请口述为什么 softmax 要减最大值。',
      payload: { title: '口述：数值稳定 softmax', follow_up_count: 1 },
    }
    const answeredOral: InterviewItemState = {
      ...oralItem,
      answered: true,
      score: 80,
      self_rating: 4,
      response: '减最大值不改变结果，但避免 overflow。',
      feedback_md: '自评 4/5（80 分）。请对照参考要点。',
      dimensions: { 口述表达: 80 },
      payload: {
        title: '口述：数值稳定 softmax',
        key_points: ['利用平移不变性', '避免 exp 溢出'],
        follow_ups: [{ question: '温度影响什么？', hit_points: ['分布尖锐程度'] }],
        rubric_hint: '按“问题 → 原理 → 例子”回答。',
        linked_units: ['attn-01-softmax'],
      },
    }
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/sess-oral/answers') && method === 'POST') {
        return json(sessionWith(answeredOral, { id: 'sess-oral' }))
      }
      if (url.includes('/sess-oral') && method === 'GET') {
        return json(sessionWith(oralItem, { id: 'sess-oral', mode: 'oral', mode_name: '口述题' }))
      }
      return json({})
    })
    renderWithQuery(
      <Routes>
        <Route path="/interview/:sessionId" element={<InterviewRoomPage />} />
      </Routes>,
      '/interview/sess-oral',
    )
    expect(await screen.findByText('请口述为什么 softmax 要减最大值。')).toBeInTheDocument()
    expect(screen.getAllByText('口述题').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('回答内容'), {
      target: { value: '减最大值不改变结果，但避免 overflow。' },
    })
    fireEvent.click(screen.getByRole('button', { name: '自评 4 星' }))
    fireEvent.click(screen.getByRole('button', { name: '提交回答并自评' }))
    expect(await screen.findByText('参考要点')).toBeInTheDocument()
    expect(screen.getByText('利用平移不变性')).toBeInTheDocument()
    expect(screen.getByText('追问链（1）')).toBeInTheDocument()
    expect(screen.getByText('Q1')).toBeInTheDocument()
    expect(screen.getByText('温度影响什么？')).toBeInTheDocument()
    expect(screen.getAllByText(/自评 4\/5/).length).toBeGreaterThan(0)
  })
})

describe('InterviewReportPage', () => {
  it('renders score, dimensions, weak tags, recommendations and questions', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview/:sessionId/report" element={<InterviewReportPage />} />
      </Routes>,
      '/interview/done-1/report',
    )
    expect(await screen.findByRole('heading', { name: '快问快答 · 面试报告' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /下载 Markdown 报告/ })).toHaveAttribute(
      'href',
      '/api/interviews/done-1/report.md',
    )
    expect(screen.getByText('弱项标签')).toBeInTheDocument()
    expect(screen.getByText('#softmax × 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Softmax 与注意力分数/ })).toHaveAttribute(
      'href',
      '/units/attention-01-softmax',
    )
    expect(screen.getByText('为什么 softmax 要减最大值？')).toBeInTheDocument()
    expect(screen.getByText(/减去最大值利用平移不变性/)).toBeInTheDocument()
    expect(screen.getByText('请讲一次 SFT/LoRA 改造。')).toBeInTheDocument()
    expect(screen.getByText('只对 assistant 部分计算 loss')).toBeInTheDocument()
    expect(screen.getByText(/完成 2\/2 题/)).toBeInTheDocument()
  })
})
