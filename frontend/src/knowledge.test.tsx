import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KnowledgePage } from './pages/KnowledgePage'
import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphNodeType,
  KnowledgeGraphResponse,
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

function makeGraph(): KnowledgeGraphResponse {
  const nodes: KnowledgeGraphNode[] = [
    {
      id: 'unit:attn-01-softmax',
      type: 'unit',
      title: 'Softmax 与注意力分数',
      label: 'Softmax 与注意力分数',
      summary: '数值稳定与温度',
      tags: ['attention', 'softmax'],
      route: '/units/attention-01-softmax',
      external_url: null,
      ref_id: 'attn-01-softmax',
      meta: {},
      updated_at: null,
      degree: 4,
    },
    {
      id: 'lesson:m01-pytorch-basics',
      type: 'lesson',
      title: 'PyTorch 最小训练循环',
      label: 'PyTorch 最小训练循环',
      summary: '从张量到 optimizer.step',
      tags: [],
      route: '/lessons/m01-pytorch-basics',
      external_url: null,
      ref_id: 'm01-pytorch-basics',
      meta: {},
      updated_at: null,
      degree: 1,
    },
    {
      id: 'question:q1',
      type: 'question',
      title: 'Softmax 为什么要减最大值？',
      label: 'Softmax 为什么要减最大值？',
      summary: 'Softmax 为什么要减最大值？',
      tags: ['attention'],
      route: '/units/attention-01-softmax',
      external_url: null,
      ref_id: 'q1',
      meta: {},
      updated_at: null,
      degree: 1,
    },
    {
      id: 'frontier:deepseek-r1',
      type: 'frontier',
      title: 'DeepSeek-R1：用强化学习激发推理能力',
      label: 'DeepSeek-R1',
      summary: '推理模型与 RLVR',
      tags: ['attention'],
      route: '/frontier',
      external_url: 'https://arxiv.org/abs/2501.12948',
      ref_id: 'deepseek-r1',
      meta: {},
      updated_at: null,
      degree: 1,
    },
    {
      id: 'resource:minimind-repo',
      type: 'resource',
      title: 'MiniMind 主仓',
      label: 'MiniMind 主仓',
      summary: '从零训练小 LLM',
      tags: [],
      route: '/resources',
      external_url: 'https://github.com/jingyaogong/minimind',
      ref_id: 'minimind-repo',
      meta: {},
      updated_at: null,
      degree: 2,
    },
    {
      id: 'tag:attention',
      type: 'tag',
      title: '#attention',
      label: '#attention',
      summary: '关联 4 个知识点',
      tags: [],
      route: null,
      external_url: null,
      ref_id: 'attention',
      meta: { tag: 'attention' },
      updated_at: null,
      degree: 4,
    },
    {
      id: 'tag:softmax',
      type: 'tag',
      title: '#softmax',
      label: '#softmax',
      summary: '关联 2 个知识点',
      tags: [],
      route: null,
      external_url: null,
      ref_id: 'softmax',
      meta: { tag: 'softmax' },
      updated_at: null,
      degree: 2,
    },
    {
      id: 'unresolved:未完成笔记',
      type: 'unresolved',
      title: '未完成笔记',
      label: '未完成笔记',
      summary: '有笔记引用了这个标题，但还没有同名笔记。',
      tags: [],
      route: null,
      external_url: null,
      ref_id: null,
      meta: { raw_title: '未完成笔记' },
      updated_at: null,
      degree: 1,
    },
  ]
  const edges: KnowledgeGraphEdge[] = [
    { id: 'e1', source: 'unit:attn-01-softmax', target: 'tag:attention', relation: 'tagged' },
    { id: 'e2', source: 'unit:attn-01-softmax', target: 'tag:softmax', relation: 'tagged' },
    { id: 'e3', source: 'unit:attn-01-softmax', target: 'question:q1', relation: 'has_question' },
    {
      id: 'e4',
      source: 'lesson:m01-pytorch-basics',
      target: 'resource:minimind-repo',
      relation: 'uses_resource',
    },
    {
      id: 'e5',
      source: 'frontier:deepseek-r1',
      target: 'unit:attn-01-softmax',
      relation: 'linked_unit',
    },
    { id: 'e6', source: 'resource:minimind-repo', target: 'tag:attention', relation: 'tagged' },
    { id: 'e7', source: 'question:q1', target: 'tag:attention', relation: 'tagged' },
    { id: 'e8', source: 'frontier:deepseek-r1', target: 'tag:attention', relation: 'tagged' },
  ]
  for (const note of notes) {
    const nodeId = `note:${note.id}`
    nodes.push({
      id: nodeId,
      type: 'note',
      title: note.title,
      label: note.title,
      summary: note.excerpt,
      tags: note.tags,
      route: `/knowledge?note=${note.id}`,
      external_url: null,
      ref_id: note.id,
      meta: { source_refs: note.source_refs },
      updated_at: note.updated_at,
      degree: 2 + note.tags.length,
    })
    for (const tag of note.tags) {
      if (tag === 'attention' || tag === 'softmax') {
        edges.push({
          id: `e-${note.id}-${tag}`,
          source: nodeId,
          target: `tag:${tag}`,
          relation: 'tagged',
        })
      }
    }
    if (note.id === 'k-softmax001') {
      edges.push({ id: 'e-note-link', source: nodeId, target: 'note:k-attention', relation: 'wiki_link' })
      edges.push({
        id: 'e-note-ref',
        source: nodeId,
        target: 'unit:attn-01-softmax',
        relation: 'reference',
      })
      edges.push({
        id: 'e-note-ghost',
        source: nodeId,
        target: 'unresolved:未完成笔记',
        relation: 'unresolved_link',
      })
    }
  }
  const byType = Object.fromEntries(
    ['note', 'unit', 'lesson', 'question', 'frontier', 'resource', 'tag', 'unresolved'].map(
      (type) => [type, nodes.filter((node) => node.type === type).length],
    ),
  ) as Record<KnowledgeGraphNodeType, number>
  return {
    version: 1,
    generated_at: '2026-12-25T08:00:00+00:00',
    nodes,
    edges,
    stats: { nodes: nodes.length, edges: edges.length, by_type: byType, isolated: 0 },
  }
}

function json(data: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), 'http://localhost')
  const method = init?.method ?? 'GET'
  if (url.pathname === '/api/knowledge/graph' && method === 'GET') return json(makeGraph())
  if (url.pathname === '/api/knowledge/preview' && method === 'GET') {
    const nodeId = url.searchParams.get('node_id') ?? ''
    const type = nodeId.split(':')[0]
    if (type === 'unit') {
      return json({
        id: nodeId,
        type: 'unit',
        title: 'Softmax 与注意力分数',
        summary: '数值稳定与温度',
        content_md: '## 数学推导\n\n缩放点积注意力的完整推导与温度分析。',
        tags: ['attention', 'softmax'],
        meta: { track: 'principle', stage: 1, minutes: 35, difficulty: 3 },
        route: '/units/attention-01-softmax',
        external_url: null,
        word_count: 128,
        reading_minutes: 1,
      })
    }
    return json({
      id: nodeId,
      type,
      title: '未完成笔记',
      summary: '有笔记引用了这个标题，但还没有同名笔记。',
      content_md: '',
      tags: [],
      meta: { raw_title: '未完成笔记' },
      route: null,
      external_url: null,
      word_count: 0,
      reading_minutes: 0,
    })
  }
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

    fireEvent.change(screen.getByLabelText('搜索知识索引'), { target: { value: '注意力' } })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '注意力机制' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '未命名笔记' })).not.toBeInTheDocument()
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

  it('renders the whole-library graph, filters types and opens node inspector', async () => {
    renderPage()
    await waitForSelectedTitle('Softmax 笔记')
    expect(await screen.findByRole('img', { name: /知识图谱/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '深度单元：Softmax 与注意力分数' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '个人笔记：Softmax 笔记' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '待创建：未完成笔记' })).toBeInTheDocument()

    const unitFilter = screen.getByRole('button', { name: '筛选知识类型：深度单元' })
    fireEvent.click(unitFilter)
    expect(
      screen.queryByRole('button', { name: '深度单元：Softmax 与注意力分数' }),
    ).not.toBeInTheDocument()
    fireEvent.click(unitFilter)
    expect(
      screen.getByRole('button', { name: '深度单元：Softmax 与注意力分数' }),
    ).toBeInTheDocument()

    fireEvent.keyDown(
      screen.getByRole('button', { name: '深度单元：Softmax 与注意力分数' }),
      { key: 'Enter' },
    )
    expect(
      await screen.findByRole('heading', { name: 'Softmax 与注意力分数' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('缩放点积注意力的完整推导与温度分析。')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '关联知识' })).toBeInTheDocument()
    expect(screen.getByText('包含题目')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /打开原页面/ })).toHaveAttribute(
      'href',
      '/units/attention-01-softmax',
    )
  })

  it('creates a missing note from an unresolved graph node', async () => {
    renderPage()
    await waitForSelectedTitle('Softmax 笔记')
    fireEvent.keyDown(screen.getByRole('button', { name: '待创建：未完成笔记' }), {
      key: 'Enter',
    })
    expect(
      await screen.findByRole('heading', { name: '待创建笔记「未完成笔记」' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '创建「未完成笔记」笔记' }))
    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/knowledge/notes') && init?.method === 'POST',
      )
      expect(postCall).toBeTruthy()
      const body = JSON.parse(String(postCall?.[1]?.body)) as Record<string, unknown>
      expect(body.title).toBe('未完成笔记')
    })
    await waitForSelectedTitle('未完成笔记')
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
