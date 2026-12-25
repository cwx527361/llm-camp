import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { apiDelete, apiGet, apiPost, apiPut, formatDate } from '../api'
import { Icon } from '../components/Icon'
import { KnowledgeGraph } from '../components/knowledge/KnowledgeGraph'
import { NodeInspector } from '../components/knowledge/NodeInspector'
import { Markdown } from '../components/Markdown'
import type {
  KnowledgeGraphNode,
  KnowledgeGraphResponse,
  KnowledgeListResponse,
  KnowledgeNoteDetail,
  KnowledgeNoteSummary,
} from '../types'

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function noteQueryKey(query: string, tag: string) {
  return ['knowledge-notes', query, tag] as const
}

export function KnowledgePage() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [draftTags, setDraftTags] = useState('')
  const [draftRefs, setDraftRefs] = useState('')

  const listQuery = useQuery<KnowledgeListResponse>({
    queryKey: noteQueryKey(query, tagFilter),
    queryFn: () => {
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (tagFilter) params.set('tag', tagFilter)
      const suffix = params.toString()
      return apiGet(`/api/knowledge/notes${suffix ? `?${suffix}` : ''}`)
    },
  })

  const detailQuery = useQuery<KnowledgeNoteDetail>({
    queryKey: ['knowledge-note', selectedId],
    queryFn: () => apiGet(`/api/knowledge/notes/${selectedId}`),
    enabled: Boolean(selectedId),
  })

  const graphQuery = useQuery<KnowledgeGraphResponse>({
    queryKey: ['knowledge-graph'],
    queryFn: () => apiGet('/api/knowledge/graph'),
    retry: false,
  })

  const notes = useMemo(() => listQuery.data?.items ?? [], [listQuery.data])
  const detail = detailQuery.data ?? null
  const graph = graphQuery.data ?? null
  const selectedNode = useMemo(
    () =>
      activeNodeId && graph
        ? graph.nodes.find((node) => node.id === activeNodeId) ?? null
        : null,
    [activeNodeId, graph],
  )
  const graphNodeById = useMemo(
    () => new Map((graph?.nodes ?? []).map((node) => [node.id, node])),
    [graph],
  )

  useEffect(() => {
    if (!selectedId && notes.length > 0) {
      setSelectedId(notes[0].id)
    }
  }, [notes, selectedId])

  useEffect(() => {
    if (!detail) return
    setDraftTitle(detail.title)
    setDraftContent(detail.content_md)
    setDraftTags(detail.tags.join(', '))
    setDraftRefs(detail.source_refs.join(', '))
  }, [detail])

  const invalidateKnowledge = () => {
    void queryClient.invalidateQueries({ queryKey: ['knowledge-notes'] })
    void queryClient.invalidateQueries({ queryKey: ['knowledge-note'] })
    void queryClient.invalidateQueries({ queryKey: ['knowledge-graph'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload: { title?: string; tags?: string[] } = {}) =>
      apiPost<KnowledgeNoteDetail>('/api/knowledge/notes', {
        title: payload.title?.trim() || '未命名笔记',
        content_md: '',
        tags: payload.tags ?? [],
        source_refs: [],
      }),
    onSuccess: (created) => {
      setSelectedId(created.id)
      setActiveNodeId(null)
      queryClient.setQueryData(['knowledge-note', created.id], created)
      void queryClient.invalidateQueries({ queryKey: ['knowledge-notes'] })
      void queryClient.invalidateQueries({ queryKey: ['knowledge-graph'] })
    },
  })

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedId) throw new Error('没有选中的笔记')
      return apiPut<KnowledgeNoteDetail>(`/api/knowledge/notes/${selectedId}`, {
        title: draftTitle,
        content_md: draftContent,
        tags: splitList(draftTags),
        source_refs: splitList(draftRefs),
      })
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['knowledge-note', updated.id], updated)
      invalidateKnowledge()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (noteId: string) => apiDelete(`/api/knowledge/notes/${noteId}`),
    onSuccess: (_result, deletedId) => {
      queryClient.setQueriesData<KnowledgeListResponse>(
        { queryKey: ['knowledge-notes'] },
        (old) =>
          old
            ? {
                ...old,
                items: old.items.filter((item) => item.id !== deletedId),
                total: Math.max(0, old.total - 1),
              }
            : old,
      )
      setSelectedId(null)
      setActiveNodeId(null)
      invalidateKnowledge()
    },
  })

  const dirty =
    detail !== null &&
    (draftTitle !== detail.title ||
      draftContent !== detail.content_md ||
      draftTags !== detail.tags.join(', ') ||
      draftRefs !== detail.source_refs.join(', '))

  const selectNote = (noteId: string) => {
    saveMutation.reset()
    deleteMutation.reset()
    setSelectedId(noteId)
    setActiveNodeId(null)
  }

  const handleSelectGraphNode = (nodeId: string | null) => {
    setActiveNodeId(nodeId)
    if (!nodeId) return
    if (nodeId.startsWith('note:')) {
      const noteId = nodeId.slice(5)
      if (noteId !== selectedId) {
        saveMutation.reset()
        deleteMutation.reset()
        setSelectedId(noteId)
      }
      window.setTimeout(() => {
        document
          .getElementById('knowledge-note-panel')
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      }, 0)
    }
  }

  const requestDelete = () => {
    if (!detail) return
    const confirmed = window.confirm(`确定删除笔记「${detail.title}」吗？文件也会从 vault/notes 删除。`)
    if (confirmed) deleteMutation.mutate(detail.id)
  }

  const createGhostNote = (node: KnowledgeGraphNode) => {
    if (createMutation.isPending) return
    const title = String(node.meta.raw_title ?? node.title)
    createMutation.mutate({ title })
  }

  const mutationError = createMutation.error || saveMutation.error || deleteMutation.error
  const activeIsNonNote = Boolean(
    activeNodeId && selectedNode && selectedNode.type !== 'note',
  )
  const showNoteEditor = selectedId !== null
  const graphStats = graph?.stats ?? null
  const noteCount = graphStats?.by_type.note ?? listQuery.data?.total ?? notes.length
  const heroStats = [
    { label: '知识节点', value: graphStats ? graphStats.nodes : '—' },
    { label: '知识关联', value: graphStats ? graphStats.edges : '—' },
    { label: '个人笔记', value: noteCount },
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6 lg:p-8">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-100/80 px-6 py-7 sm:px-8 lg:px-10 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl dark:bg-sky-700/20" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-300/30 blur-3xl dark:bg-violet-800/20" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-sky-800 backdrop-blur dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-200">
              <Icon name="network" size={14} />
              PERSONAL KNOWLEDGE GRAPH
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
              知识库
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              以本地 Markdown 为真源：写下原子笔记，用{' '}
              <code className="rounded bg-white/70 px-1 dark:bg-slate-800">[[标题]]</code>{' '}
              和来源引用连接；图谱会把笔记与单元、讲义、题目、前沿、资源通过标签与知识关系自动连成一张网。
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-2.5 py-1 backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/60">
                <Icon name="book" size={13} className="text-sky-600 dark:text-sky-400" />
                Markdown 真源
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-2.5 py-1 backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/60">
                <Icon name="network" size={13} className="text-violet-600 dark:text-violet-300" />
                双向链接 + 来源引用
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-2.5 py-1 backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/60">
                <Icon name="sparkles" size={13} className="text-amber-600 dark:text-amber-300" />
                标签自动关联全量知识
              </span>
              {graphStats && graphStats.nodes > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1 text-emerald-700 backdrop-blur dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {graphStats.isolated === 0
                    ? '全部知识已连通'
                    : `${graphStats.isolated} 个孤岛待连接`}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => createMutation.mutate({})}
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              {createMutation.isPending ? '创建中…' : '＋ 新建笔记'}
            </button>
            <div className="grid grid-cols-3 gap-2">
              {heroStats.map((item) => (
                <div
                  key={item.label}
                  className="min-w-[84px] rounded-2xl border border-white/70 bg-white/80 px-3 py-2.5 text-center shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/70"
                >
                  <div className="text-xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                    {item.value}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {mutationError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          操作失败：{mutationError instanceof Error ? mutationError.message : '未知错误'}
        </div>
      )}

      <KnowledgeGraph
        graph={graph}
        loading={graphQuery.isLoading}
        error={
          graphQuery.error instanceof Error
            ? graphQuery.error.message
            : graphQuery.error
              ? '未知错误'
              : null
        }
        onRetry={() => void graphQuery.refetch()}
        selectedNodeId={activeNodeId}
        onSelectNode={handleSelectGraphNode}
        onCloseOverlay={() => setActiveNodeId(null)}
        overlay={
          activeIsNonNote && selectedNode ? (
            <NodeInspector
              node={selectedNode}
              edges={graph?.edges ?? []}
              nodeById={graphNodeById}
              onSelectNode={(nodeId) => handleSelectGraphNode(nodeId)}
              onCreateGhost={createGhostNote}
              creatingGhost={createMutation.isPending}
            />
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <label htmlFor="knowledge-search" className="text-xs font-medium text-slate-500">
              搜索标题、正文或标签
            </label>
            <input
              id="knowledge-search"
              aria-label="搜索笔记"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索笔记…"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            />
            {(listQuery.data?.tags.length ?? 0) > 0 && (
              <div className="mt-2.5">
                <div className="text-[11px] text-slate-500">标签</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setTagFilter('')}
                    className={`rounded-full border px-2 py-0.5 text-[11px] ${
                      tagFilter === ''
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-300 hover:border-violet-400 dark:border-slate-700'
                    }`}
                  >
                    全部
                  </button>
                  {listQuery.data?.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      aria-label={`标签 ${tag}`}
                      onClick={() => setTagFilter(tagFilter === tag ? '' : tag)}
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${
                        tagFilter === tag
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-slate-300 hover:border-violet-400 dark:border-slate-700'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">
              <span>笔记</span>
              <span>{listQuery.data?.total ?? 0} 篇</span>
            </div>
            {listQuery.isLoading ? (
              <div className="p-4 text-sm text-slate-500">正在加载笔记…</div>
            ) : listQuery.error ? (
              <div className="p-4 text-sm text-red-600 dark:text-red-400">
                加载失败：{listQuery.error instanceof Error ? listQuery.error.message : '未知错误'}
              </div>
            ) : notes.length === 0 ? (
              <div className="p-4 text-xs leading-relaxed text-slate-500">
                {query || tagFilter
                  ? '没有匹配的笔记，试试清除搜索或标签过滤。'
                  : '还没有笔记。点右上角「新建笔记」开始第一条原子笔记。'}
              </div>
            ) : (
              <ul className="max-h-[34rem] divide-y divide-slate-100 overflow-auto dark:divide-slate-800">
                {notes.map((note: KnowledgeNoteSummary) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => selectNote(note.id)}
                      className={`block w-full px-3 py-2.5 text-left transition ${
                        selectedId === note.id
                          ? 'bg-sky-50 dark:bg-sky-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium">{note.title}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatDate(note.updated_at)}
                        </span>
                      </div>
                      {note.excerpt && (
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                          {note.excerpt}
                        </div>
                      )}
                      {note.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {note.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 p-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-700">
            <div className="font-medium text-slate-600 dark:text-slate-300">图谱是怎么连起来的？</div>
            <div className="mt-1.5 space-y-1">
              <p>
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">[[标题]]</code>{' '}
                连接笔记；标签把笔记和单元、题目、前沿、资源连到同一个主题。
              </p>
              <p>
                来源引用支持{' '}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">unit:attn-01-softmax</code>
                、lesson、question、frontier、resource 等前缀。
              </p>
              <p>点击图谱节点查看关联；拖拽节点、滚轮缩放，或按类型筛选。</p>
            </div>
          </div>
        </aside>

        <main className="min-w-0" id="knowledge-note-panel">
          {showNoteEditor && detailQuery.isLoading && !detail ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              正在打开笔记…
            </div>
          ) : showNoteEditor && detailQuery.error && !detail ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              无法打开笔记：{detailQuery.error instanceof Error ? detailQuery.error.message : '未知错误'}
            </div>
          ) : showNoteEditor && detail ? (
            <>
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor="note-title" className="text-[11px] text-slate-500">
                      标题
                    </label>
                    <input
                      id="note-title"
                      aria-label="笔记标题"
                      value={draftTitle}
                      onChange={(event) => setDraftTitle(event.target.value)}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-lg font-semibold outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <span className="mt-5 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800">
                    {detail.id}
                  </span>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <label htmlFor="note-tags" className="text-[11px] text-slate-500">
                      标签（逗号分隔）
                    </label>
                    <input
                      id="note-tags"
                      aria-label="标签"
                      value={draftTags}
                      onChange={(event) => setDraftTags(event.target.value)}
                      placeholder="attention, softmax"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="note-refs" className="text-[11px] text-slate-500">
                      来源引用（逗号分隔，可选）
                    </label>
                    <input
                      id="note-refs"
                      aria-label="来源引用"
                      value={draftRefs}
                      onChange={(event) => setDraftRefs(event.target.value)}
                      placeholder="unit:attn-01-softmax, lesson:m01-pytorch-basics"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="mt-3 grid gap-3 xl:grid-cols-2">
                  <div>
                    <label htmlFor="note-content" className="text-[11px] text-slate-500">
                      正文（Markdown，支持 LaTeX 与 [[wiki link]]）
                    </label>
                    <textarea
                      id="note-content"
                      aria-label="笔记正文"
                      value={draftContent}
                      onChange={(event) => setDraftContent(event.target.value)}
                      rows={14}
                      placeholder="写下一个概念、一段经验或一个待验证的问题…"
                      className="mt-0.5 w-full resize-y rounded-lg border border-slate-300 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">预览</div>
                    <div className="mt-0.5 min-h-64 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-950/40">
                      {draftContent.trim() ? (
                        <Markdown>{draftContent}</Markdown>
                      ) : (
                        <div className="text-xs text-slate-400">正文预览会显示在这里。</div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="text-[11px] text-slate-400">
                    创建于 {formatDate(detail.created_at)} · 更新于 {formatDate(detail.updated_at)}
                    {dirty && (
                      <span className="ml-2 text-amber-600 dark:text-amber-400">有未保存修改</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={requestDelete}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/30"
                    >
                      {deleteMutation.isPending ? '删除中…' : '删除笔记'}
                    </button>
                    <button
                      type="button"
                      disabled={!dirty || saveMutation.isPending}
                      onClick={() => saveMutation.mutate()}
                      className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saveMutation.isPending ? '保存中…' : '保存笔记'}
                    </button>
                  </div>
                </div>
              </section>

              <section className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-semibold">引用 / 出链（{detail.links.length}）</h2>
                  {detail.links.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">正文里还没有 [[wiki link]]。</p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {detail.links.map((link) =>
                        link.resolved && link.to_note_id ? (
                          <li key={`${link.to_note_id}-${link.raw_title}`}>
                            <button
                              type="button"
                              onClick={() => selectNote(link.to_note_id as string)}
                              className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs text-sky-800 hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200"
                            >
                              [[{link.raw_title}]]
                            </button>
                          </li>
                        ) : (
                          <li
                            key={`unresolved-${link.raw_title}`}
                            title="还没有同名笔记；创建后会形成双向链接"
                          >
                            <span className="rounded-full border border-dashed border-amber-300 px-2.5 py-0.5 text-xs text-amber-700 dark:border-amber-800 dark:text-amber-300">
                              [[{link.raw_title}]] 未解析
                            </span>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-semibold">反向链接（{detail.backlinks.length}）</h2>
                  {detail.backlinks.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">
                      还没有其他笔记链接到这里。在别的笔记里写 [[{detail.title}]] 试试。
                    </p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {detail.backlinks.map((link) => (
                        <li key={link.id}>
                          <button
                            type="button"
                            aria-label={`打开反向链接：${link.title}`}
                            onClick={() => selectNote(link.id)}
                            className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs text-violet-800 hover:border-violet-400 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-200"
                          >
                            ← {link.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">
                <Icon name="book" size={32} />
              </div>
              <h2 className="mt-3 text-lg font-semibold">把学到的、做过的，沉淀成自己的知识</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                建议一条笔记只讲清一个概念或一段经验：先在正文写下自己的理解，再用{' '}
                <code className="rounded bg-slate-100 px-1 text-xs dark:bg-slate-800">[[标题]]</code>{' '}
                连接到相关笔记；也可以记录来源引用，例如 unit:attn-01-softmax。上方图谱已展示平台内的全部知识。
              </p>
              <button
                type="button"
                onClick={() => createMutation.mutate({})}
                disabled={createMutation.isPending}
                className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
              >
                新建第一条笔记
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}
