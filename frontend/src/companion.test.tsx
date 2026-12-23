import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AICompanionPanel } from './components/companion/AICompanionPanel'
import { Markdown } from './components/Markdown'
import type { TutorSessionDetail, TutorStatus, UnitDetail } from './types'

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
  tags: ['attention'],
  prerequisites: [],
  objectives: ['理解 softmax'],
  progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
  state: 'available',
  content_md:
    '## 直觉\n\nsoftmax 把分数变成概率。\n\n## 数学推导\n\n先减最大值再取 exp。\n\n## 来源\n\n- 课程',
  question_count: 4,
  source_urls: ['https://transformers.run/c1/attention/'],
  license: 'MIT',
}

const connectedStatus: TutorStatus = {
  connected: true,
  models: ['qwen4-35b-a3b'],
  base_url: 'http://localhost:1235/v1',
  model: 'qwen4-35b-a3b',
  selected_model: 'qwen4-35b-a3b',
  is_local: true,
  error: null,
  rag_chunks: 31,
}

const disconnectedStatus: TutorStatus = {
  ...connectedStatus,
  connected: false,
  selected_model: null,
  models: [],
  error: '无法连接 LM Studio',
}

const citation = {
  source_type: 'unit',
  source_id: 'attn-01-softmax',
  title: 'Softmax 与注意力分数 · 直觉',
  url: '/units/attention-01-softmax',
  anchor: '直觉',
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

function sseResponse(events: [string, unknown][]) {
  const encoder = new TextEncoder()
  const text = events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('')
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text))
      controller.close()
    },
  })
  return { ok: true, body: stream }
}

let status: TutorStatus = connectedStatus
let companionSessions: { id: string }[] = []
let oldSession: TutorSessionDetail | null = null

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url.includes('/api/tutor/status')) return json(status)
  if (url.includes('/api/tutor/companion/chat') && method === 'POST') {
    return sseResponse([
      ['session', { session_id: 'sess-1', user_message_id: 1 }],
      ['citations', { citations: [citation] }],
      ['delta', { text: '陪学' }],
      ['delta', { text: '讲解 [1]' }],
      ['done', { message_id: 2, content: '陪学讲解 [1]', citations: [citation] }],
    ])
  }
  if (url.includes('/api/tutor/sessions/sess-old')) {
    if (oldSession) return json(oldSession)
    return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) }
  }
  if (url.includes('/api/tutor/sessions')) {
    return json({ items: companionSessions, total: companionSessions.length })
  }
  return json({})
})

beforeEach(() => {
  status = connectedStatus
  companionSessions = []
  oldSession = null
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AICompanionPanel unit={unit} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AI companion', () => {
  it('explains the whole unit with streaming content and citations', async () => {
    renderPanel()
    expect(await screen.findByText(/已连接 · qwen4-35b-a3b/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'AI 讲解整章' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '数学推导' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'AI 讲解整章' }))
    expect(await screen.findByText(/陪学讲解/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /\[1\] Softmax 与注意力分数 · 直觉/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('请带我通览这一章')).toBeInTheDocument()

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/tutor/companion/chat') && init?.method === 'POST',
      )
      expect(call).toBeTruthy()
      const body = JSON.parse(String(call?.[1]?.body ?? '{}')) as Record<string, unknown>
      expect(body.unit_id).toBe('attn-01-softmax')
      expect(body.intent).toBe('explain')
      expect(body.section).toBeUndefined()
    })
  })

  it('explains a selected section and keeps the session for follow-up chat', async () => {
    renderPanel()
    await screen.findByText(/已连接 · qwen4-35b-a3b/)
    fireEvent.click(screen.getByRole('button', { name: '数学推导' }))
    const explainSection = screen.getByRole('button', { name: 'AI 讲解「数学推导」' })
    fireEvent.click(explainSection)

    expect(await screen.findByText('请讲解「数学推导」')).toBeInTheDocument()
    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/tutor/companion/chat'),
      )
      expect(calls.length).toBe(1)
      const body = JSON.parse(String(calls[0][1]?.body ?? '{}')) as Record<string, unknown>
      expect(body.intent).toBe('explain')
      expect(body.section).toBe('数学推导')
    })
    expect(await screen.findByText(/陪学讲解/)).toBeInTheDocument()
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: '停止生成' }),
      ).not.toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('向陪学 AI 提问'), {
      target: { value: '为什么要除以 sqrt(d_k)？' },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送陪学问答' }))
    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/tutor/companion/chat'),
      )
      expect(calls.length).toBe(2)
      const body = JSON.parse(String(calls[1][1]?.body ?? '{}')) as Record<string, unknown>
      expect(body.intent).toBe('chat')
      expect(body.message).toBe('为什么要除以 sqrt(d_k)？')
      expect(body.section).toBe('数学推导')
      expect(body.session_id).toBe('sess-1')
    })
  })

  it('restores the latest companion session and can start a new conversation', async () => {
    companionSessions = [{ id: 'sess-old' }]
    oldSession = {
      id: 'sess-old',
      mode: 'companion',
      title: '陪学 · Softmax 与注意力分数',
      unit_id: unit.id,
      created_at: '2026-12-23T01:00:00+00:00',
      updated_at: '2026-12-23T01:00:00+00:00',
      messages: [
        {
          id: 1,
          session_id: 'sess-old',
          role: 'user',
          content: '请带我通览这一章',
          citations: [],
          created_at: '2026-12-23T01:00:00+00:00',
        },
        {
          id: 2,
          session_id: 'sess-old',
          role: 'assistant',
          content: '之前保存的陪学讲解',
          citations: [citation],
          created_at: '2026-12-23T01:00:00+00:00',
        },
      ],
    }
    renderPanel()
    expect(await screen.findByText('之前保存的陪学讲解')).toBeInTheDocument()
    expect(screen.getByText('请带我通览这一章')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '新对话' }))
    expect(screen.queryByText('之前保存的陪学讲解')).not.toBeInTheDocument()
    expect(screen.getByText(/点击上方按钮/)).toBeInTheDocument()
  })

  it('disables generation when LM Studio is disconnected', async () => {
    status = disconnectedStatus
    renderPanel()
    expect(await screen.findAllByText(/LM Studio 未连接/)).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'AI 讲解整章' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '发送陪学问答' })).toBeDisabled()
  })

  it('renders chapter-level AI explain buttons in markdown headings', () => {
    const onAskSection = vi.fn()
    render(
      <Markdown onAskSection={onAskSection}>
        {'## 直觉\n\n内容\n\n## 来源\n\n出处'}
      </Markdown>,
    )
    expect(screen.getByRole('heading', { name: '直觉' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'AI 讲解「来源」' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'AI 讲解「直觉」' }))
    expect(onAskSection).toHaveBeenCalledWith('直觉')
  })
})
