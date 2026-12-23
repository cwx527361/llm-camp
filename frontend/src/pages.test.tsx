import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MistakesPage } from './pages/MistakesPage'
import { ReviewPage } from './pages/ReviewPage'
import { UnitPage } from './pages/UnitPage'
import type { DueReviewItem, MistakeItem, Question, UnitDetail } from './types'

const question: Question = {
  id: 'q-test-001',
  unit_id: 'attn-01-softmax',
  type: 'single',
  stem_md: '哪个实现是数值稳定的 softmax？',
  options: ['直接 exp', '先减最大值', '取绝对值', '加噪声'],
  answer: 'B',
  explanation_md: '减去最大值利用平移不变性。',
  difficulty: 2,
  bloom: 'understand',
  tags: ['softmax'],
  source: { kind: 'adapted', url: 'https://transformers.run/c1/attention/', license: 'Apache-2.0' },
  status: 'verified',
  version: 1,
}

const unit: UnitDetail = {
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
  tags: ['attention', 'softmax'],
  prerequisites: [],
  objectives: ['理解 softmax'],
  progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
  state: 'available',
  content_md: '## 直觉\n\nSoftmax 把分数变成**概率分布**。\n\n## 来源\n\n- 示例',
  question_count: 1,
  source_urls: ['https://transformers.run/c1/attention/'],
  license: 'MIT',
}

const dueItem: DueReviewItem = {
  question,
  card: {
    question_id: question.id,
    due_at: '2026-12-22T10:00:00+00:00',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    last_review_at: null,
  },
}

const mistakeItem: MistakeItem = {
  question,
  wrong_count: 2,
  last_wrong_at: '2026-12-22T10:00:00+00:00',
  resolved_at: null,
  resolved: false,
}

type JsonResponse = { ok: boolean; json: () => Promise<unknown> }

function json(data: unknown): JsonResponse {
  return { ok: true, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url.includes('/api/units/attention-01-softmax') && method === 'POST') {
    return json({ unit_id: unit.id, slug: unit.slug, progress: { ...unit.progress, status: 'done' } })
  }
  if (url.includes('/api/units/attention-01-softmax/note')) {
    return json({ unit_id: unit.id, slug: unit.slug, progress: unit.progress })
  }
  if (url.includes('/api/units/attention-01-softmax')) return json(unit)
  if (url.includes('/api/questions')) return json({ items: [question], total: 1 })
  if (url.includes('/api/review/due')) return json({ items: [dueItem], total: 1 })
  if (url.includes('/api/review/')) {
    return json({
      log_id: 1,
      question_id: question.id,
      rating: 3,
      card: { ...dueItem.card, due_at: '2026-12-25T10:00:00+00:00', state: 'review', reps: 1 },
      next_due_at: '2026-12-25T10:00:00+00:00',
      interval_days: 3,
    })
  }
  if (url.includes('/api/mistakes') && url.includes('/resolve')) {
    return json({ question_id: question.id, resolved_at: '2026-12-22T10:00:00+00:00' })
  }
  if (url.includes('/api/mistakes')) return json({ items: [mistakeItem], total: 1 })
  if (url.includes('/api/tutor/status')) {
    return json({
      connected: true,
      models: ['qwen4-35b-a3b'],
      base_url: 'http://localhost:1235/v1',
      model: 'qwen4-35b-a3b',
      selected_model: 'qwen4-35b-a3b',
      is_local: true,
      error: null,
      rag_chunks: 31,
    })
  }
  if (url.includes('/api/tutor/sessions')) return json({ items: [], total: 0 })
  if (url.includes('/api/roadmap')) return json({ tracks: [], total: 0, completed: 0 })
  if (url.includes('/api/dashboard')) return json({})
  return json({})
})

function withProviders(children: ReactNode, initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

describe('learning pages', () => {
  it('renders a unit, markdown, quiz, sources, and completes it', async () => {
    withProviders(
      <Routes>
        <Route path="/units/:slug" element={<UnitPage />} />
      </Routes>,
      '/units/attention-01-softmax',
    )
    expect(
      await screen.findByRole('heading', { name: 'Softmax 与注意力分数' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '直觉' })).toBeInTheDocument()
    expect(screen.getByText('随堂测验')).toBeInTheDocument()
    expect(screen.getByText('来源与许可')).toBeInTheDocument()
    expect(screen.getByText('AI 陪学')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'AI 讲解「直觉」' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('https://transformers.run/c1/attention/').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: '标记完成' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/units/attention-01-softmax/complete') &&
          init?.method === 'POST',
      )
      expect(call).toBeTruthy()
    })
  })

  it('reveals a due review answer and submits a Good rating', async () => {
    withProviders(<ReviewPage />, '/review')
    expect(await screen.findByText('显示答案与要点')).toBeInTheDocument()
    fireEvent.click(screen.getByText('显示答案与要点'))
    expect(screen.getAllByText('B. 先减最大值').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /3 · 良好/ }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/review/q-test-001') && init?.method === 'POST',
      )
      expect(call).toBeTruthy()
      const body = JSON.parse(String(call?.[1]?.body ?? '{}')) as { rating: number }
      expect(body.rating).toBe(3)
    })
  })

  it('lists mistakes and marks one as resolved', async () => {
    withProviders(<MistakesPage />, '/mistakes')
    expect(await screen.findByText('错题本')).toBeInTheDocument()
    expect(screen.getByText('累计答错 2 次')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '标记已掌握' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).includes('/resolve') && init?.method === 'POST',
      )
      expect(call).toBeTruthy()
    })
  })
})
