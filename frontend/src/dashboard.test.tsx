import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from './pages/DashboardPage'
import type { DashboardData } from './types'

const dashboard: DashboardData = {
  date: '2026-12-25',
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
    oral_question: null,
    tutor_tasks: [],
  },
  streak_days: 3,
  accuracy: {
    d7: { total: 4, correct: 3, accuracy: 75 },
    d30: { total: 8, correct: 6, accuracy: 75 },
    all: { total: 10, correct: 8, accuracy: 80 },
  },
  radar: [{ key: 'attention', label: '注意力', value: 80, attempts: 5, correct: 4 }],
  weak_tags: [],
  upcoming_due: [{ date: '2026-12-25', label: '今天', count: 2 }],
  tracks: [
    {
      track: 'tool',
      label: '工具线',
      total: 3,
      completed: 1,
      percent: 33,
      attempts: 4,
      correct: 3,
      accuracy: 75,
      study_minutes: 6,
    },
  ],
  totals: {
    units: 3,
    units_completed: 1,
    units_available: 2,
    questions: 20,
    attempts: 4,
    open_mistakes: 1,
  },
  periods: {
    today: {
      key: 'today',
      label: '今日',
      start_date: '2026-12-25',
      end_date: '2026-12-25',
      range_label: '12-25',
      attempts: 4,
      correct: 3,
      accuracy: 75,
      review_logs: 1,
      total_activities: 5,
      study_minutes: 6,
      active_days: 1,
      units_completed: 1,
      lessons_completed: 0,
    },
    week: {
      key: 'week',
      label: '本周',
      start_date: '2026-12-21',
      end_date: '2026-12-25',
      range_label: '12-21 ~ 12-25',
      attempts: 10,
      correct: 8,
      accuracy: 80,
      review_logs: 4,
      total_activities: 14,
      study_minutes: 42,
      active_days: 4,
      units_completed: 2,
      lessons_completed: 1,
    },
    month: {
      key: 'month',
      label: '本月',
      start_date: '2026-12-01',
      end_date: '2026-12-25',
      range_label: '2026-12',
      attempts: 30,
      correct: 25,
      accuracy: 83.3,
      review_logs: 12,
      total_activities: 42,
      study_minutes: 120,
      active_days: 10,
      units_completed: 4,
      lessons_completed: 2,
    },
    all: {
      key: 'all',
      label: '全部',
      start_date: null,
      end_date: '2026-12-25',
      range_label: '全部时间',
      attempts: 50,
      correct: 40,
      accuracy: 80,
      review_logs: 20,
      total_activities: 70,
      study_minutes: 240,
      active_days: 18,
      units_completed: 6,
      lessons_completed: 3,
    },
  },
  daily_trend: Array.from({ length: 14 }, (_, index) => ({
    date: `2026-12-${String(12 + index).padStart(2, '0')}`,
    label: index === 13 ? '今天' : `12/${12 + index}`,
    weekday: '周五',
    attempts: index === 13 ? 4 : 1,
    correct: index === 13 ? 3 : 1,
    accuracy: index === 13 ? 75 : 100,
    review_logs: index === 13 ? 1 : 0,
    total_activities: index === 13 ? 5 : 1,
    study_minutes: index === 13 ? 6 : 2,
  })),
  weekly_trend: Array.from({ length: 8 }, (_, index) => ({
    week_start: `2026-11-${String(3 + index * 7).padStart(2, '0')}`,
    week_end: `2026-11-${String(9 + index * 7).padStart(2, '0')}`,
    label: `11/${3 + index * 7} 周`,
    is_current: index === 7,
    attempts: index === 7 ? 10 : 3,
    correct: index === 7 ? 8 : 2,
    accuracy: 80,
    review_logs: 4,
    total_activities: index === 7 ? 14 : 4,
    study_minutes: 42,
    active_days: 4,
  })),
  stages: [
    {
      id: 'foundation',
      order: 1,
      title: '基础与 Transformer 直觉',
      short_title: 'Transformer 基础',
      unit_ids: ['attn-01-softmax'],
      lesson_ids: ['m01-pytorch-basics'],
      unit_total: 3,
      unit_completed: 1,
      lesson_total: 1,
      lesson_completed: 0,
      attempts: 4,
      correct: 3,
      accuracy: 75,
      study_minutes: 6,
      active_days: 1,
      progress_percent: 25,
    },
    {
      id: 'frontier',
      order: 6,
      title: '前沿与面试',
      short_title: '前沿与面试',
      unit_ids: [],
      lesson_ids: ['m16-frontier-models'],
      unit_total: 0,
      unit_completed: 0,
      lesson_total: 3,
      lesson_completed: 0,
      attempts: 0,
      correct: 0,
      accuracy: 0,
      study_minutes: 0,
      active_days: 0,
      progress_percent: 0,
    },
  ],
  question_types: [
    { type: 'single', label: '单选题', attempts: 3, correct: 3, accuracy: 100 },
    { type: 'oral', label: '口述题', attempts: 1, correct: 0, accuracy: 0 },
  ],
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => dashboard })),
  )
})

function renderDashboard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DashboardPage insights', () => {
  it('shows weekly period metrics, stage progress and question type performance', async () => {
    renderDashboard()
    expect(await screen.findByRole('heading', { name: '多维度学习洞察' })).toBeInTheDocument()
    expect(screen.getByText('本周 · 12-21 ~ 12-25')).toBeInTheDocument()
    expect(screen.getByText('答对 8 题')).toBeInTheDocument()
    expect(screen.getByText('完成 2 单元 · 1 讲义')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '阶段进度' })).toBeInTheDocument()
    expect(screen.getByText('Transformer 基础')).toBeInTheDocument()
    expect(screen.getByText('1/3 单元 · 0/1 讲义')).toBeInTheDocument()
    expect(screen.getByText('25%')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '题型表现' })).toBeInTheDocument()
    expect(screen.getByText('单选题')).toBeInTheDocument()
    expect(screen.getByText('作答 3 次 · 答对 3 题')).toBeInTheDocument()
    expect(screen.getByText('正确率 75%')).toBeInTheDocument()
  })

  it('switches between time windows and daily/weekly trend views', async () => {
    renderDashboard()
    await screen.findByRole('heading', { name: '多维度学习洞察' })
    fireEvent.click(screen.getByRole('button', { name: '今日' }))
    expect(screen.getByText('今日 · 12-25')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '本月' }))
    expect(screen.getByText('本月 · 2026-12')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '全部' }))
    expect(screen.getByText('全部 · 全部时间')).toBeInTheDocument()
    expect(screen.getByText('近 14 天学习活动')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '8 周' }))
    expect(screen.getByText('近 8 周学习活动')).toBeInTheDocument()
    expect(screen.getByText('近 8 周学习活动').closest('div')).toHaveTextContent('柱高 = 答题 + 间隔复习次数')
  })
})
