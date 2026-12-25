import { Link } from 'react-router-dom'
import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgePreview,
} from '../../types'
import { Icon } from '../Icon'
import { Markdown } from '../Markdown'
import {
  NODE_TYPE_META,
  NODE_TYPE_ORDER,
  RELATION_LABELS,
  REVERSE_RELATION_LABELS,
} from './graphMeta'

interface Props {
  node: KnowledgeGraphNode
  preview?: KnowledgePreview | null
  loading?: boolean
  error?: string | null
  edges: KnowledgeGraphEdge[]
  nodeById: Map<string, KnowledgeGraphNode>
  onSelectNode: (nodeId: string) => void
  onCreateGhost: (node: KnowledgeGraphNode) => void
  creatingGhost?: boolean
}

const TRACK_LABELS: Record<string, string> = {
  tool: '工具线',
  principle: '原理线',
  frontier: '前沿线',
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  cloze: '填空题',
  oral: '口述题',
}

function metaChips(node: KnowledgeGraphNode, preview?: KnowledgePreview | null): string[] {
  const meta: Record<string, unknown> = { ...node.meta, ...(preview?.meta ?? {}) }
  const chips: string[] = []
  if (node.type === 'unit') {
    const track = String(meta.track ?? '')
    if (track) chips.push(TRACK_LABELS[track] ?? track)
    if (meta.stage !== undefined && meta.stage !== null) chips.push(`阶段 ${meta.stage}`)
    if (meta.minutes) chips.push(`${meta.minutes} 分钟`)
    if (meta.difficulty) chips.push(`难度 ${meta.difficulty}/5`)
  } else if (node.type === 'lesson') {
    if (meta.minutes) chips.push(`${meta.minutes} 分钟`)
  } else if (node.type === 'question') {
    const type = String(meta.question_type ?? '')
    if (type) chips.push(QUESTION_TYPE_LABELS[type] ?? type)
    if (meta.difficulty) chips.push(`难度 ${meta.difficulty}/5`)
    if (meta.unit_title) chips.push(`所属单元 · ${meta.unit_title}`)
  } else if (node.type === 'frontier') {
    if (meta.category) chips.push(String(meta.category))
    if (meta.date) chips.push(String(meta.date))
    if (meta.interview_relevance) chips.push(`面试相关度 ${meta.interview_relevance}/5`)
  } else if (node.type === 'resource') {
    if (meta.kind) chips.push(String(meta.kind))
    if (meta.language) chips.push(String(meta.language))
    if (meta.license) chips.push(String(meta.license))
  } else if (node.type === 'note') {
    const refs = Array.isArray(meta.source_refs) ? meta.source_refs.length : 0
    if (refs > 0) chips.push(`${refs} 条来源引用`)
  }
  return chips
}

function readingMinutes(node: KnowledgeGraphNode, preview?: KnowledgePreview | null): string {
  if (preview && preview.word_count > 0) {
    return `约 ${preview.word_count} 字 · ${Math.max(1, preview.reading_minutes)} 分钟阅读`
  }
  if (node.type === 'tag' || node.type === 'unresolved') return ''
  return ''
}

export function KnowledgeReader({
  node,
  preview,
  loading,
  error,
  edges,
  nodeById,
  onSelectNode,
  onCreateGhost,
  creatingGhost,
}: Props) {
  const meta = NODE_TYPE_META[node.type]
  const isGhost = node.type === 'unresolved'
  const rawTitle = String(node.meta.raw_title ?? node.title)
  const chips = metaChips(node, preview)
  const tags = preview?.tags?.length ? preview.tags : node.tags
  const reading = readingMinutes(node, preview)

  const relations: Array<{ edge: KnowledgeGraphEdge; other: KnowledgeGraphNode; label: string }> = []
  for (const edge of edges) {
    if (edge.source === node.id) {
      const other = nodeById.get(edge.target)
      if (other) relations.push({ edge, other, label: RELATION_LABELS[edge.relation] ?? edge.relation })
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
  relations.sort(
    (a, b) =>
      NODE_TYPE_ORDER.indexOf(a.other.type) - NODE_TYPE_ORDER.indexOf(b.other.type) ||
      a.other.label.localeCompare(b.other.label, 'zh-CN'),
  )

  const routeLinkClass =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300'

  return (
    <article className="px-5 py-5 sm:px-6 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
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
          {reading && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">{reading}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {node.route && !isGhost && (
            <Link to={node.route} className={routeLinkClass}>
              打开原页面 ↗
            </Link>
          )}
          {node.external_url && (
            <a
              href={node.external_url}
              target="_blank"
              rel="noreferrer"
              className={routeLinkClass}
            >
              查看原文 ↗
            </a>
          )}
        </div>
      </div>

      <h1 className="mt-3 text-2xl font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-100">
        {isGhost ? `待创建笔记「${rawTitle}」` : node.title}
      </h1>

      {(node.summary || preview?.summary) && (
        <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          {node.summary || preview?.summary}
        </p>
      )}

      {(chips.length > 0 || tags.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
            >
              {chip}
            </span>
          ))}
          {tags.map((tag) => {
            const tagId = `tag:${tag.trim().toLowerCase()}`
            return nodeById.has(tagId) ? (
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

      {isGhost ? (
        <div className="mt-5 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-950/20">
          <p className="text-sm leading-relaxed text-amber-800 dark:text-amber-200">
            有笔记通过 <code className="rounded bg-amber-100 px-1 dark:bg-amber-950">[[{rawTitle}]]</code>{' '}
            引用了这个标题，但它还没有对应的笔记。创建后，原来的引用会自动解析成双向链接，并出现在图谱的「个人笔记」分组里。
          </p>
          <button
            type="button"
            disabled={creatingGhost}
            onClick={() => onCreateGhost(node)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:opacity-50"
          >
            {creatingGhost ? '创建中…' : `创建「${rawTitle}」笔记`}
          </button>
        </div>
      ) : node.type === 'tag' ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
          这是一个跨类型的主题标签。图谱会自动把带有
          <code className="mx-1 rounded bg-white px-1 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            #{rawTitle}
          </code>
          标签的笔记、单元、题目、前沿与资源关联到同一个主题下。
        </div>
      ) : loading ? (
        <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 dark:border-slate-800" aria-label="正在加载知识预览">
          <div className="h-4 w-11/12 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          <div className="h-4 w-10/12 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          <div className="h-4 w-8/12 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : error ? (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300" role="alert">
          无法加载知识预览：{error}
        </div>
      ) : preview?.content_md ? (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="kg-reader-md">
            <Markdown>{preview.content_md}</Markdown>
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          这张知识卡暂时没有可预览的正文，可以先从下面的关联知识开始探索。
        </div>
      )}

      <section className="mt-7 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Icon name="network" size={14} className="text-slate-400" />
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">关联知识</h2>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {relations.length} 条
          </span>
        </div>
        {relations.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            这个节点暂时没有关联。试试给它添加标签，或在笔记里用 [[标题]] 引用它。
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {relations.map(({ edge, other, label }) => {
              const otherMeta = NODE_TYPE_META[other.type]
              return (
                <button
                  key={`${edge.id}-${other.id}`}
                  type="button"
                  onClick={() => onSelectNode(other.id)}
                  title={`${otherMeta.label} · ${label}: ${other.title}`}
                  className="group inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-left text-xs text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-800 dark:hover:text-sky-300"
                >
                  <span
                    className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: otherMeta.color }}
                  />
                  <span className="max-w-[11rem] truncate">{other.label}</span>
                  <span className="shrink-0 text-[10px] text-slate-400 group-hover:text-sky-500 dark:text-slate-500">
                    {label}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </article>
  )
}
