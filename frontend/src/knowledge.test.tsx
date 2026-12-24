import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KnowledgePage } from './pages/KnowledgePage'
import type {
  KnowledgeListResponse,
  KnowledgeNoteDetail,
  KnowledgeNoteSummary,
} from './types'

function makeNotes(): KnowledgeNoteDetail[] {
  return [
    {
      id: 'k-softmax001',
      title: 'Softmax 笔记',
      content_md: '# Softmax\n\n数值稳定写法与温度。\n\n关联 [[注意力机制]] 和 [[未完成笔记]]。',
      tags: ['attention', 'softmax'],
      source_refs: ['unit:attn-01-softmax'],
      excerpt: '数值稳定写法与温度。',
      created_at: '2026-12-24T08:00:00+00:00',
      updated_at: '2026-12-24T09:00:00+00:00',
      links: [
        { raw_title: '注意力机制', to_note_id: 'k-attention', resolved: true },
        { raw_title: '未完成笔记', to_note_id: null, resolved: false },
      ],
      backlinks: [{ id: 'k-attention', title: '注意力机制' }],
    },
    {
      id: 'k-attention',
      title: '注意力机制',
      content_md: 'QKV 与缩放点积注意力。',
      tags: ['attention'],
      source_refs: [],
      excerpt: 'QKV 与缩放点积注意力。',
      created_at: '2026-12-24T08:10:00+00:00',
      updated_at: '2026-12-24T08:30:00+00:00',
      links: [],
      backlinks: [{ id: 'k-softmax001', title: 'Softmax 笔记' }],
    },
  ]
}

function summarize(note: KnowledgeNoteDetail): KnowledgeNoteSummary {
  return {
    id: note.id,
    title: note.title,
    tags: note.tags,
    source_refs: note.source_refs,
    excerpt: note.excerpt,
    created_at: note.created_at,
    updated_at: note.updated_at,
  }
}

let notes: KnowledgeNoteDetail[] = []

function json(data: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), 'http://localhost')
  const method = init?.method ?? 'GET'
  if (url.pathname === '/api/knowledge/notes' && method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').toLowerCase()
    const tag = url.searchParams.get('tag') ?? ''
    const filtered = notes.filter((note) => {
      if (tag && !note.tags.includes(tag)) return false
      if (!q) return true
      return [note.title, note.content_md, ...note.tags].join(' ').toLowerCase().includes(q)
    })
    const body: KnowledgeListResponse = {
      items: filtered.map(summarize),
      total: filtered.length,
      tags: [...new Set(notes.flatMap((note) => note.tags))].sort(),
    }
    return json(body)
  }
  if (url.pathname === '/api/knowledge/notes' && method === 'POST') {
    const payload = JSON.parse(String(init?.body ?? '{}')) as {
      title: string
      tags: string[]
      source_refs: string[]
    }
    const created: KnowledgeNoteDetail = {
      id: 'k-new00000001',
      title: payload.title,
      content_md: '',
      tags: payload.tags,
      source_refs: payload.source_refs,
      excerpt: '',
      created_at: '2026-12-24T10:00:00+00:00',
      updated_at: '2026-12-24T10:00:00+00:00',
      links: [],
      backlinks: [],
    }
    notes = [created, ...notes]
    return json(created, 201)
  }
  const noteMatch = url.pathname.match(/^\/api\/knowledge\/notes\/([^/]+)$/)
  if (noteMatch) {
    const noteId = noteMatch[1]
    const index = notes.findIndex((note) => note.id === noteId)
    if (index === -1) return json({ detail: 'note not found' }, 404)
    if (method === 'GET') return json(notes[index])
    if (method === 'PUT') {
      const payload = JSON.parse(String(init?.body ?? '{}')) as Partial<KnowledgeNoteDetail>
      const updated: KnowledgeNoteDetail = {
        ...notes[index],
        ...payload,
        excerpt: (payload.content_md ?? notes[index].content_md).slice(0, 60),
        updated_at: '2026-12-24T11:00:00+00:00',
      }
      notes = notes.map((note, i) => (i === index ? updated : note))
      return json(updated)
    }
    if (method === 'DELETE') {
      notes = notes.filter((note) => note.id !== noteId)
      return json({ deleted: true, id: noteId })
    }
  }
  return json({ detail: 'not found' }, 404)
})

beforeEach(() => {
  notes = makeNotes()
  vi.restoreAllMocks()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/knowledge']}>
        <KnowledgePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function waitForSelectedTitle(title: string) {
  await waitFor(() => {
    expect(screen.getByLabelText('笔记标题')).toHaveValue(title)
  })
}

describe('KnowledgePage', () => {
  it('renders notes, markdown preview, wiki links, and backlinks', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: '知识库' })).toBeInTheDocument()
    await waitForSelectedTitle('Softmax 笔记')
    expect(screen.getByRole('heading', { name: 'Softmax' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '[[注意力机制]]' })).toBeInTheDocument()
    expect(screen.getByText('[[未完成笔记]] 未解析')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '打开反向链接：注意力机制' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/2 篇/)).toBeInTheDocument()
    expect(screen.getByLabelText('来源引用')).toHaveValue('unit:attn-01-softmax')
  })

  it('saves edits through PUT and updates list title', async () => {
    renderPage()
    await waitForSelectedTitle('Softmax 笔记')
    fireEvent.change(screen.getByLabelText('笔记标题'), {
      target: { value: 'Softmax 与温度' },
    })
    fireEvent.change(screen.getByLabelText('笔记正文'), {
      target: { value: '# Softmax\n\n更新后的正文 [[注意力机制]]' },
    })
    expect(screen.getByText('有未保存修改')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '保存笔记' }))
    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/knowledge/notes/k-softmax001') &&
          init?.method === 'PUT',
      )
      expect(putCall).toBeTruthy()
      const body = JSON.parse(String(putCall?.[1]?.body)) as Record<string, unknown>
      expect(body.title).toBe('Softmax 与温度')
      expect(body.content_md).toContain('更新后的正文')
      expect(body.tags).toEqual(['attention', 'softmax'])
      expect(body.source_refs).toEqual(['unit:attn-01-softmax'])
    })
    await waitFor(() => expect(screen.queryByText('有未保存修改')).not.toBeInTheDocument())
  })

  it('creates a new note, filters by search, and deletes with confirmation', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    await waitForSelectedTitle('Softmax 笔记')

    fireEvent.click(screen.getByRole('button', { name: /新建笔记/ }))
    await waitForSelectedTitle('未命名笔记')
    expect(screen.getByText('k-new00000001')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('搜索笔记'), { target: { value: '注意力' } })
    await waitFor(() => {
      const searchCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/api/knowledge/notes?q='),
      )
      expect(searchCall).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: '删除笔记' }))
    expect(confirmSpy).toHaveBeenCalled()
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/knowledge/notes/k-new00000001') &&
          init?.method === 'DELETE',
      )
      expect(deleteCall).toBeTruthy()
    })
  })

  it('shows empty state when there are no notes', async () => {
    notes = []
    renderPage()
    expect(
      await screen.findByText('把学到的、做过的，沉淀成自己的知识'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新建第一条笔记' })).toBeInTheDocument()
  })
})
