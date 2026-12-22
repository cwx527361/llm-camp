import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QuestionPractice } from './QuestionPractice'
import type { Question } from '../types'

const question: Question = {
  id: 'q-test-001',
  unit_id: 'attn-01-softmax',
  type: 'single',
  stem_md: '哪个实现是数值稳定的 softmax？',
  options: ['直接 exp', '先减最大值', '取绝对值', '加噪声'],
  answer: 'B',
  explanation_md: '减去最大值利用平移不变性，防止 exp 溢出。',
  difficulty: 2,
  bloom: 'understand',
  tags: ['softmax'],
  source: { kind: 'adapted', url: 'https://transformers.run/c1/attention/', license: 'Apache-2.0' },
  status: 'verified',
  version: 1,
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  if (url.includes('/attempt')) {
    const body = JSON.parse(String(init?.body ?? '{}')) as { answer?: string }
    const correct = body.answer === 'B'
    return {
      ok: true,
      json: async () => ({
        attempt_id: 1,
        question_id: question.id,
        correct,
        answer: 'B',
        explanation_md: question.explanation_md,
        source: question.source,
        payload: {},
        in_mistakes: !correct,
        fsrs: null,
        attempted_at: '2026-12-22T10:00:00+00:00',
      }),
    }
  }
  return { ok: true, json: async () => ({}) }
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderPractice() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <QuestionPractice questions={[question]} title="随堂练习" />
    </QueryClientProvider>,
  )
}

describe('QuestionPractice', () => {
  it('submits a single-choice answer and shows explanation', async () => {
    renderPractice()
    expect(screen.getByText('随堂练习')).toBeInTheDocument()
    fireEvent.click(screen.getByText('先减最大值'))
    fireEvent.click(screen.getByRole('button', { name: '提交答案' }))

    expect(await screen.findByText('回答正确 ✓')).toBeInTheDocument()
    expect(screen.getByText(/正确答案：B\. 先减最大值/)).toBeInTheDocument()
    expect(screen.getByText(/减去最大值利用平移不变性/)).toBeInTheDocument()

    const attemptCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/attempt'))
    expect(attemptCall).toBeTruthy()
    const body = JSON.parse(String(attemptCall?.[1]?.body ?? '{}')) as {
      answer: string
      confidence: string
    }
    expect(body.answer).toBe('B')
    expect(body.confidence).toBe('fuzzy')
  })

  it('shows wrong-answer feedback and adds to mistake notice', async () => {
    renderPractice()
    fireEvent.click(screen.getByText('直接 exp'))
    fireEvent.click(screen.getByRole('button', { name: '提交答案' }))

    expect(await screen.findByText('回答错误 ✗')).toBeInTheDocument()
    expect(screen.getByText(/已加入错题本与复习队列/)).toBeInTheDocument()
  })

  it('runs the oral self-assessment flow', async () => {
    const oral: Question = {
      ...question,
      id: 'q-test-oral',
      type: 'oral',
      stem_md: '讲清楚 softmax 为什么减最大值。',
      options: null,
      answer: null,
      key_points: ['利用平移不变性', '避免 exp 溢出'],
      follow_ups: [{ question: '温度影响什么？', hit_points: ['分布的尖锐程度'] }],
    }
    fetchMock.mockImplementationOnce(async () => ({
      ok: true,
      json: async () => ({
        attempt_id: 2,
        question_id: oral.id,
        correct: true,
        answer: null,
        explanation_md: null,
        source: oral.source,
        payload: { key_points: oral.key_points },
        in_mistakes: false,
        fsrs: null,
        attempted_at: '2026-12-22T10:00:00+00:00',
      }),
    }))
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <QuestionPractice questions={[oral]} title="随堂练习" />
      </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '开始 60 秒口述' }))
    fireEvent.click(screen.getByRole('button', { name: '结束并查看要点' }))
    expect(screen.getByText('参考要点')).toBeInTheDocument()
    expect(screen.getByText('利用平移不变性')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: '提交自评' }))
    expect(await screen.findByText('自评通过 ✓')).toBeInTheDocument()
  })
})
