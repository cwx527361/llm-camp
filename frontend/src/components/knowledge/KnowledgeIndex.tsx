import { useEffect, useMemo, useState } from 'react'
import type {
  KnowledgeGraphNode,
  KnowledgeGraphNodeType,
} from '../../types'
import { Icon } from '../Icon'
import { NODE_TYPE_META, NODE_TYPE_ORDER } from './graphMeta'

interface Props {
  nodes: KnowledgeGraphNode[]
  activeNodeId: string | null
  selectedNoteId: string | null
  onSelectNode: (nodeId: string) => void
  loading?: boolean
}

const DEFAULT_COLLAPSED: KnowledgeGraphNodeType[] = [
  'lesson',
  'question',
  'frontier',
  'resource',
  'tag',
]

export function KnowledgeIndex({
  nodes,
  activeNodeId,
  selectedNoteId,
  onSelectNode,
  loading,
}: Props) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<KnowledgeGraphNodeType>>(
    () => new Set(DEFAULT_COLLAPSED),
  )

  const effectiveActive = activeNodeId ?? (selectedNoteId ? `note:${selectedNoteId}` : null)
  const keyword = query.trim().toLowerCase()
  const searching = keyword.length > 0

  const filtered = useMemo(() => {
    if (!searching) return nodes
    return nodes.filter((node) =>
      [node.title, node.label, node.summary, ...node.tags]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    )
  }, [nodes, keyword, searching])

  const groups = useMemo(() => {
    return NODE_TYPE_ORDER.map((type) => ({
      type,
      meta: NODE_TYPE_META[type],
      items: filtered.filter((node) => node.type === type),
    })).filter((group) => group.items.length > 0)
  }, [filtered])

  useEffect(() => {
    if (!activeNodeId) return
    const activeType = nodes.find((node) => node.id === activeNodeId)?.type
    if (!activeType) return
    setCollapsed((previous) => {
      if (!previous.has(activeType)) return previous
      const next = new Set(previous)
      next.delete(activeType)
      return next
    })
  }, [activeNodeId, nodes])

  const toggle = (type: KnowledgeGraphNodeType) => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-slate-100 px-3 py-3 dark:border-slate-800">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
            知识索引
          </span>
          <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
            {nodes.length}
          </span>
        </div>
        <label className="relative mt-2 block">
          <span className="sr-only">搜索知识索引</span>
          <Icon
            name="search"
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            aria-label="搜索知识索引"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="筛选知识点…"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none transition focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {loading ? (
          <p className="px-2 py-4 text-xs text-slate-500">正在加载知识索引…</p>
        ) : groups.length === 0 ? (
          <p className="px-2 py-4 text-xs text-slate-500">
            {searching ? '没有匹配的知识节点。' : '还没有可浏览的知识。'}
          </p>
        ) : (
          groups.map((group) => {
            const isCollapsed = !searching && collapsed.has(group.type)
            return (
              <div key={group.type} className="mb-1.5">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggle(group.type)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 transition hover:bg-slate-50 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800/60 dark:hover:text-slate-300"
                >
                  <Icon
                    name="chevron-down"
                    size={12}
                    className={`shrink-0 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: group.meta.color }}
                  />
                  <span className="flex-1">{group.meta.label}</span>
                  <span className="tabular-nums font-normal">
                    {group.type === 'note' ? `${group.items.length} 篇` : group.items.length}
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="ml-2 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2 dark:border-slate-800">
                    {group.items.map((node) => {
                      const active = node.id === effectiveActive
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => onSelectNode(node.id)}
                          title={node.title}
                          aria-current={active ? 'true' : undefined}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] leading-snug transition ${
                            active
                              ? 'bg-sky-50 font-medium text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <span
                            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: group.meta.color }}
                          />
                          <span className="truncate">{node.title}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
