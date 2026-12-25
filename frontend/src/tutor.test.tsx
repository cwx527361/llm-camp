import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TutorPage } from './pages/TutorPage'
import type {
  TutorDraft,
  TutorSessionDetail,
  TutorSessionSummary,
  TutorStatus,
} from './types'

const disconnectedStatus: TutorStatus = {
  connected: false,
  models: [],
  base_url: 'http://localhost:1234/v1',
  model: 'auto',
  selected_model: null,
  is_local: true,
  error: '无法连接 LM Studio（本地模型服务未启动或端点不可达）',
  rag_chunks: 31,
}

const connectedStatus: TutorStatus = {
  ...disconnectedStatus,
  connected: true,
  models: ['qwen3-8b'],
  selected_model: 'qwen3-8b',
  error: null,
}

const citation = {
  source_type: 'unit',
  source_id: 'attn-01-softmax',
  title: 'Softmax 与注意力分数 · 数学推导',
  url: '/units/attention-01-softmax',
  anchor: '数学推导',
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

function sseResponse(chunks: string[]) {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return { ok: true, body: stream }
}

let status: TutorStatus = disconnectedStatus
let drafts: TutorDraft[] = []
let sessionItems: TutorSessionSummary[] = []
let sessionDetails: Record<string, TutorSessionDetail> = {}
let chatStreamFactory: (() => unknown) | null = null

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url.includes('/api/tutor/status')) return json(status)
  if (url.includes('/api/roadmap')) return json({ tracks: [], total: 0, completed: 0 })
  if (url.includes('/api/tutor/sessions/')) {
    const id = decodeURIComponent(
      url.split('/api/tutor/sessions/')[1]?.split('?')[0] ?? '',
    )
    return json(sessionDetails[id] ?? { detail: 'not found' })
  }
  if (url.includes('/api/tutor/sessions')) {
    return json({ items: sessionItems, total: sessionItems.length })
  }
  if (url.includes('/api/tutor/chat') && method === 'POST') {
    if (chatStreamFactory) return chatStreamFactory()
    const sse = [
      'event: session\ndata: {"session_id":"sess-1","user_message_id":1}\n\n',
      `event: citations\ndata: ${JSON.stringify({ citations: [citation] })}\n\n`,
      'event: delta\ndata: {"text":"Softmax "}\n\n',
    ].join('')
    const sse2 = [
      'event: delta\ndata: {"text":"要减最大值 [1]"}\n\n',
      `event: done\ndata: ${JSON.stringify({
        message_id: 2,
        content: 'Softmax 要减最大值 [1]',
        citations: [citation],
      })}\n\n`,
    ].join('')
    return sseResponse([sse, sse2])
  }
  if (url.includes('/api/tutor/drafts') && url.includes('/accept') && method === 'POST') {
    return json({ draft: { ...drafts[0], status: 'accepted' }, question_id: 'ai-test1' })
  }
  if (url.includes('/api/tutor/drafts')) return json({ items: drafts, total: drafts.length })
  return json({ items: [], total: 0 })
})

beforeEach(() => {
  status = disconnectedStatus
  drafts = []
  sessionItems = []
  sessionDetails = {}
  chatStreamFactory = null
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderTutor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/tutor']}>
        <TutorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TutorPage', () => {
  it('shows offline status and switches modes', async () => {
    renderTutor()
    expect(await screen.findByText('LM Studio 未连接')).toBeInTheDocument()
    expect(screen.getByText('答疑')).toBeInTheDocument()
    expect(screen.getByText('出题')).toBeInTheDocument()
    expect(screen.getByText('口述批改')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '学习建议' }))
    expect(screen.getByText('今日 20 分钟学习计划')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '草稿箱' }))
    expect(await screen.findByText(/没有待审核草稿/)).toBeInTheDocument()
  })

  it('streams chat deltas and renders citation links', async () => {
    status = connectedStatus
    renderTutor()
    expect(await screen.findByText('AI 助教已连接')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('提问内容'), {
      target: { value: '为什么 softmax 要减最大值？' },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    expect(await screen.findByText(/Softmax 要减最大值/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /\[1\] Softmax 与注意力分数 · 数学推导/ }),
    ).toBeInTheDocument()
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/tutor/chat'))
    expect(call?.[1]?.method).toBe('POST')
    expect(String(call?.[1]?.body)).toContain('为什么 softmax 要减最大值')
    expect(screen.getByLabelText('提问内容')).toHaveValue('')
  })

  it('shows streaming reasoning and tool calls in the conversation', async () => {
    status = connectedStatus
    const args = '{"query":"softmax"}'
    const toolCall = { id: 'call_1', name: 'search_notes', arguments: args }
    chatStreamFactory = () =>
      sseResponse([
        [
          'event: session\ndata: {"session_id":"trace-1","user_message_id":1}\n\n',
          `event: citations\ndata: ${JSON.stringify({ citations: [] })}\n\n`,
          `event: reasoning\ndata: ${JSON.stringify({ text: '先分析 ' })}\n\n`,
          `event: reasoning\ndata: ${JSON.stringify({ text: '再检查' })}\n\n`,
          `event: tool_call\ndata: ${JSON.stringify({ index: 0, ...toolCall })}\n\n`,
          `event: delta\ndata: ${JSON.stringify({ text: '最终答案' })}\n\n`,
          `event: done\ndata: ${JSON.stringify({
            message_id: 2,
            content: '最终答案',
            citations: [],
            reasoning: '先分析 再检查',
            tool_calls: [toolCall],
          })}\n\n`,
        ].join(''),
      ])

    renderTutor()
    await screen.findByText('AI 助教已连接')
    fireEvent.change(screen.getByLabelText('提问内容'), {
      target: { value: '为什么 softmax 要减最大值？' },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    expect(await screen.findByText('最终答案')).toBeInTheDocument()
    expect(screen.getByText('思考过程')).toBeInTheDocument()
    expect(screen.getByText('先分析 再检查')).toBeInTheDocument()
    expect(screen.getByText('工具调用')).toBeInTheDocument()
    expect(screen.getByText('search_notes')).toBeInTheDocument()
    expect(screen.getByText('call_1')).toBeInTheDocument()
    expect(screen.getByText(/"query": "softmax"/)).toBeInTheDocument()

    const toggle = screen.getByRole('button', { name: /思考过程/ })
    fireEvent.click(toggle)
    expect(screen.queryByText('先分析 再检查')).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByText('先分析 再检查')).toBeInTheDocument()
  })

  it('restores reasoning and tool calls from session history', async () => {
    sessionItems = [
      {
        id: 'hist-1',
        mode: 'chat',
        title: '带思考的历史会话',
        unit_id: null,
        message_count: 2,
        last_message: '历史回答',
        created_at: '2026-12-22T10:00:00+00:00',
        updated_at: '2026-12-22T10:00:00+00:00',
      },
    ]
    sessionDetails['hist-1'] = {
      id: 'hist-1',
      mode: 'chat',
      title: '带思考的历史会话',
      unit_id: null,
      created_at: '2026-12-22T10:00:00+00:00',
      updated_at: '2026-12-22T10:00:00+00:00',
      messages: [
        {
          id: 1,
          session_id: 'hist-1',
          role: 'user',
          content: '历史问题',
          citations: [],
          created_at: '2026-12-22T10:00:00+00:00',
        },
        {
          id: 2,
          session_id: 'hist-1',
          role: 'assistant',
          content: '历史回答',
          citations: [],
          reasoning: '历史思考片段',
          tool_calls: [{ id: 'call_h', name: 'lookup_notes', arguments: '{"q":"x"}' }],
          created_at: '2026-12-22T10:00:00+00:00',
        },
      ],
    }

    renderTutor()
    await screen.findByText('LM Studio 未连接')
    fireEvent.click(await screen.findByText('带思考的历史会话'))

    expect(await screen.findByText('历史回答')).toBeInTheDocument()
    expect(screen.getByText('历史思考片段')).toBeInTheDocument()
    expect(screen.getByText('lookup_notes')).toBeInTheDocument()
    expect(screen.getByText(/"q": "x"/)).toBeInTheDocument()
  })

  it('accepts a draft from the drafts tab', async () => {
    drafts = [
      {
        id: 'draft-1',
        kind: 'question',
        unit_id: 'attn-01-softmax',
        payload: {
          type: 'single',
          stem_md: 'AI 变式题？',
          options: ['A', 'B'],
          answer: 'B',
          explanation_md: '解析',
          difficulty: 2,
          tags: ['softmax'],
        },
        status: 'draft',
        question_id: null,
        created_at: '2026-12-22T10:00:00+00:00',
        updated_at: '2026-12-22T10:00:00+00:00',
        notice: 'AI 生成 · 请核对',
      },
    ]
    renderTutor()
    await screen.findByText('LM Studio 未连接')
    fireEvent.click(screen.getByRole('button', { name: '草稿箱' }))
    expect(await screen.findByText('AI 变式题？')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '采纳为题库草稿' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/accept'))
      expect(call?.[1]?.method).toBe('POST')
    })
  })
})
