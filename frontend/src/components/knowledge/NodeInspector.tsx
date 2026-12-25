import { Link } from 'react-router-dom'
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '../../types'
import { NODE_TYPE_META, RELATION_LABELS, REVERSE_RELATION_LABELS } from './graphMeta'

interface Props {
  node: KnowledgeGraphNode
  edges: KnowledgeGraphEdge[]
  nodeById: Map<string, KnowledgeGraphNode>
  onSelectNode: (nodeId: string) => void
  onCreateGhost: (node: KnowledgeGraphNode) => void
  creatingGhost?: boolean
}

export function NodeInspector({
  node,
  edges,
  nodeById,
  onSelectNode,
  onCreateGhost,
  creatingGhost,
}: Props) {
  const meta = NODE_TYPE_META[node.type]
  const relations: Array<{ edge: KnowledgeGraphEdge; other: KnowledgeGraphNode; label: string }> = []
  for (const edge of edges) {
    if (edge.source === node.id) {
      const other = nodeById.get(edge.target)
      if (other) {
        relations.push({
          edge,
          other,
          label: RELATION_LABELS[edge.relation] ?? edge.relation,
        })
      }
    } else if (edge.target === node.id) {
      const other = nodeById.get(edge.source)
      if (other) {
        relations.push({
          edge,
          other,
          label:
            REVERSE_RELATION_LABELS[edge.relation] ??
            RELATION_LABELS[edge.relation] ??
            edge.relation,
        })
      }
    }
  }
  const isGhost = node.type === 'unresolved'
  const rawTitle = String(node.meta.raw_title ?? node.title)

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{
              color: meta.color,
              backgroundColor: `color-mix(in oklab, ${meta.color} 12%, transparent)`,
            }}
          >
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: meta.color }}
            />
            {meta.label}
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {node.degree} 条关联
          </span>
        </div>

        <h2 className="mt-3 text-lg font-semibold leading-snug tracking-tight">
          {isGhost ? `待创建笔记「${rawTitle}」` : node.title}
        </h2>
        {node.summary && (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {node.summary}
          </p>
        )}

        {node.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {node.tags.map((tag) => {
              const tagId = `tag:${tag.trim().toLowerCase()}`
              const hasTagNode = nodeById.has(tagId)
              return hasTagNode ? (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectNode(tagId)}
                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 transition hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-950 dark:hover:text-sky-300"
                >
                  #{tag}
                </button>
              ) : (
                <span
                  key={tag}
                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                >
                  #{tag}
                </span>
              )
            })}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {node.route && !isGhost && (
            <Link
              to={node.route}
              className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500"
            >
              打开原页面 ↗
            </Link>
          )}
          {node.external_url && (
            <a
              href={node.external_url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:text-slate-300"
            >
              查看原文 ↗
            </a>
          )}
          {isGhost && (
            <button
              type="button"
              disabled={creatingGhost}
              onClick={() => onCreateGhost(node)}
              className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              {creatingGhost ? '创建中…' : `创建「${rawTitle}」笔记`}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">关联关系</h3>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {relations.length} 条
          </span>
        </div>
        {relations.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            这个节点暂时没有关联。试试给它添加标签，或在笔记里用 [[标题]] 引用它。
          </p>
        ) : (
          <ul className="mt-2 max-h-[24rem] space-y-1 overflow-y-auto pr-1">
            {relations.map(({ edge, other, label }) => {
              const otherMeta = NODE_TYPE_META[other.type]
              return (
                <li key={`${edge.id}-${other.id}`}>
                  <button
                    type="button"
                    onClick={() => onSelectNode(other.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: otherMeta.color }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-slate-700 dark:text-slate-200">
                        {other.label}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400 dark:text-slate-500">
                        {otherMeta.label} · {label}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-300 dark:text-slate-600">
                      →
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
