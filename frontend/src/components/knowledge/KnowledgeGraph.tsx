import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type {
  KnowledgeGraphNode,
  KnowledgeGraphNodeType,
  KnowledgeGraphResponse,
} from '../../types'
import { Icon } from '../Icon'
import {
  DEFAULT_GRAPH_HEIGHT,
  DEFAULT_GRAPH_WIDTH,
  layoutKnowledgeGraph,
} from './graphLayout'
import { NODE_TYPE_META, NODE_TYPE_ORDER } from './graphMeta'

interface Props {
  graph: KnowledgeGraphResponse | null | undefined
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  selectedNodeId: string | null
  onSelectNode: (nodeId: string | null) => void
  embedded?: boolean
}

interface ViewTransform {
  x: number
  y: number
  k: number
}

const LABEL_TYPES = new Set<KnowledgeGraphNodeType>(['note', 'unit', 'lesson'])

function nodeRadius(node: KnowledgeGraphNode): number {
  const base: Record<KnowledgeGraphNodeType, number> = {
    note: 7,
    unit: 6.5,
    lesson: 5.5,
    question: 3.6,
    frontier: 4.6,
    resource: 4.8,
    tag: 3.3,
    unresolved: 4.5,
  }
  return Math.min(15, base[node.type] + Math.sqrt(Math.max(1, node.degree)) * 0.85)
}

function computeFit(
  positions: Record<string, { x: number; y: number }>,
  width: number,
  height: number,
): ViewTransform {
  const points = Object.values(positions)
  if (points.length === 0) return { x: 0, y: 0, k: 1 }
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const padding = Math.min(54, Math.max(28, Math.min(width, height) * 0.085))
  const k = Math.min(
    (width - padding * 2) / Math.max(1, maxX - minX),
    (height - padding * 2) / Math.max(1, maxY - minY),
    1.15,
  )
  const clamped = Math.max(0.28, k)
  return {
    k: clamped,
    x: width / 2 - ((minX + maxX) / 2) * clamped,
    y: height / 2 - ((minY + maxY) / 2) * clamped,
  }
}

export function KnowledgeGraph({
  graph,
  loading,
  error,
  onRetry,
  selectedNodeId,
  onSelectNode,
  embedded = false,
}: Props) {
  const [size, setSize] = useState({
    width: DEFAULT_GRAPH_WIDTH,
    height: DEFAULT_GRAPH_HEIGHT,
  })
  const { width, height } = size
  const layout = useMemo(
    () =>
      layoutKnowledgeGraph(
        graph?.nodes ?? [],
        graph?.edges ?? [],
        size.width,
        size.height,
      ),
    [graph, size.width, size.height],
  )
  // Start with a clean core view (no fine-grained questions/tags); the type
  // filters and index still expose every knowledge item on demand.
  const [hiddenTypes, setHiddenTypes] = useState<Set<KnowledgeGraphNodeType>>(
    () => new Set(['question', 'tag']),
  )
  const [query, setQuery] = useState('')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<Record<string, { x: number; y: number }>>({})
  const [transform, setTransform] = useState<ViewTransform>({ x: 0, y: 0, k: 1 })
  const [panning, setPanning] = useState(false)

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const panRef = useRef<{
    pointerId: number
    lastX: number
    lastY: number
    startX: number
    startY: number
    moved: boolean
  } | null>(null)
  const dragRef = useRef<{
    pointerId: number
    nodeId: string
    lastX: number
    lastY: number
    startX: number
    startY: number
    moved: boolean
  } | null>(null)

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return
    const measure = () => {
      const rect = element.getBoundingClientRect()
      if (rect.width < 200 || rect.height < 200) return
      const next = { width: Math.round(rect.width), height: Math.round(rect.height) }
      setSize((previous) =>
        previous.width === next.width && previous.height === next.height ? previous : next,
      )
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [loading, error, graph, embedded])

  useEffect(() => {
    setOverrides({})
    setTransform(computeFit(layout.positions, width, height))
  }, [layout, width, height])

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const svg = svgRef.current
      if (!svg) return
      const rect = svg.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const px = ((clientX - rect.left) / rect.width) * width
      const py = ((clientY - rect.top) / rect.height) * height
      setTransform((current) => {
        const k = Math.min(3.4, Math.max(0.25, current.k * factor))
        const ratio = k / current.k
        return {
          k,
          x: px - (px - current.x) * ratio,
          y: py - (py - current.y) * ratio,
        }
      })
    },
    [width, height],
  )

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0015))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomAt, graph, loading, error, width, height])

  const zoomCenter = (factor: number) => {
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor)
  }

  const fitView = () => {
    const positions = { ...layout.positions, ...overrides }
    setTransform(computeFit(positions, width, height))
  }

  const nodes = useMemo(() => graph?.nodes ?? [], [graph])
  const edges = useMemo(() => graph?.edges ?? [], [graph])

  useEffect(() => {
    if (!selectedNodeId || !graph) return
    const selected = graph.nodes.find((node) => node.id === selectedNodeId)
    if (!selected) return
    setHiddenTypes((previous) => {
      if (!previous.has(selected.type)) return previous
      const next = new Set(previous)
      next.delete(selected.type)
      return next
    })
  }, [selectedNodeId, graph])

  const visibleNodes = useMemo(
    () => nodes.filter((node) => !hiddenTypes.has(node.type)),
    [nodes, hiddenTypes],
  )
  const visibleIds = useMemo(
    () => new Set(visibleNodes.map((node) => node.id)),
    [visibleNodes],
  )
  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
      ),
    [edges, visibleIds],
  )

  const focus = useMemo(() => {
    if (!selectedNodeId || !visibleIds.has(selectedNodeId)) return null
    const neighbors = new Set<string>([selectedNodeId])
    for (const edge of visibleEdges) {
      if (edge.source === selectedNodeId) neighbors.add(edge.target)
      if (edge.target === selectedNodeId) neighbors.add(edge.source)
    }
    return neighbors
  }, [selectedNodeId, visibleIds, visibleEdges])

  const searchMatches = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return null
    const matches = new Set<string>()
    for (const node of visibleNodes) {
      const haystack = [node.title, node.label, node.summary, ...node.tags]
        .join(' ')
        .toLowerCase()
      if (haystack.includes(keyword)) matches.add(node.id)
    }
    return matches
  }, [query, visibleNodes])

  const dimmed = (nodeId: string): boolean => {
    if (searchMatches && !searchMatches.has(nodeId)) return true
    if (focus && !focus.has(nodeId)) return true
    return false
  }

  const searchMiss = Boolean(query.trim() && searchMatches && searchMatches.size === 0)

  const pointerScale = () => {
    const svg = svgRef.current
    if (!svg) return { x: 1, y: 1 }
    const rect = svg.getBoundingClientRect()
    return {
      x: width / Math.max(1, rect.width),
      y: height / Math.max(1, rect.height),
    }
  }

  const onSvgPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (typeof svgRef.current?.setPointerCapture === 'function') {
      svgRef.current.setPointerCapture(event.pointerId)
    }
    panRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    }
    setPanning(true)
  }

  const onNodePointerDown = (
    event: ReactPointerEvent<SVGGElement>,
    nodeId: string,
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.stopPropagation()
    event.preventDefault()
    if (typeof svgRef.current?.setPointerCapture === 'function') {
      svgRef.current.setPointerCapture(event.pointerId)
    }
    const point = overrides[nodeId] ?? layout.positions[nodeId] ?? { x: 0, y: 0 }
    if (!overrides[nodeId]) {
      setOverrides((previous) => ({ ...previous, [nodeId]: point }))
    }
    dragRef.current = {
      pointerId: event.pointerId,
      nodeId,
      lastX: event.clientX,
      lastY: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    }
  }

  const onSvgPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current
    if (!svg) return
    const drag = dragRef.current
    if (drag && drag.pointerId === event.pointerId) {
      if (
        Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4
      ) {
        drag.moved = true
      }
      const scale = pointerScale()
      const dx = (event.clientX - drag.lastX) * scale.x
      const dy = (event.clientY - drag.lastY) * scale.y
      drag.lastX = event.clientX
      drag.lastY = event.clientY
      setOverrides((previous) => {
        const current = previous[drag.nodeId] ?? layout.positions[drag.nodeId] ?? {
          x: 0,
          y: 0,
        }
        return {
          ...previous,
          [drag.nodeId]: {
            x: Math.max(16, Math.min(width - 16, current.x + dx / transform.k)),
            y: Math.max(16, Math.min(height - 16, current.y + dy / transform.k)),
          },
        }
      })
      return
    }
    const pan = panRef.current
    if (pan && pan.pointerId === event.pointerId) {
      if (
        Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) > 4
      ) {
        pan.moved = true
      }
      const scale = pointerScale()
      const dx = (event.clientX - pan.lastX) * scale.x
      const dy = (event.clientY - pan.lastY) * scale.y
      pan.lastX = event.clientX
      pan.lastY = event.clientY
      setTransform((current) => ({
        ...current,
        x: current.x + dx,
        y: current.y + dy,
      }))
    }
  }

  const onSvgPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (drag && drag.pointerId === event.pointerId) {
      dragRef.current = null
      if (
        typeof svgRef.current?.hasPointerCapture === 'function' &&
        svgRef.current.hasPointerCapture(event.pointerId) &&
        typeof svgRef.current.releasePointerCapture === 'function'
      ) {
        svgRef.current.releasePointerCapture(event.pointerId)
      }
      if (!drag.moved) onSelectNode(drag.nodeId)
      return
    }
    const pan = panRef.current
    if (pan && pan.pointerId === event.pointerId) {
      const moved = pan.moved
      panRef.current = null
      setPanning(false)
      if (
        typeof svgRef.current?.hasPointerCapture === 'function' &&
        svgRef.current.hasPointerCapture(event.pointerId) &&
        typeof svgRef.current.releasePointerCapture === 'function'
      ) {
        svgRef.current.releasePointerCapture(event.pointerId)
      }
      if (!moved) onSelectNode(null)
    }
  }

  const onSvgPointerCancel = () => {
    dragRef.current = null
    panRef.current = null
    setPanning(false)
  }

  const typesWithCounts = NODE_TYPE_ORDER.filter(
    (type) => (graph?.stats.by_type[type] ?? 0) > 0,
  )

  const toggleType = (type: KnowledgeGraphNodeType) => {
    setHiddenTypes((previous) => {
      const next = new Set(previous)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  return (
    <section
      className={
        embedded
          ? 'flex h-full min-h-0 flex-col overflow-hidden bg-white dark:bg-slate-900'
          : 'overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
              <Icon name="network" size={18} />
            </span>
            <div>
              <h2 className="text-lg font-semibold">知识图谱</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {graph
                  ? hiddenTypes.size > 0
                    ? `${visibleNodes.length} 个节点 · ${visibleEdges.length} 条关联 · 核心视图`
                    : `${graph.stats.nodes} 个节点 · ${graph.stats.edges} 条关联${
                        graph.stats.isolated > 0 ? ` · ${graph.stats.isolated} 个孤岛` : ' · 全部连通'
                      }`
                  : '把笔记与平台内所有知识连成一张网'}
              </p>
            </div>
          </div>
        </div>
        <label className="relative w-full sm:w-64">
          <span className="sr-only">搜索图谱节点</span>
          <Icon
            name="search"
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            aria-label="搜索图谱节点"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索节点标题、标签…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
      </div>

      {graph && typesWithCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          {typesWithCounts.map((type) => {
            const meta = NODE_TYPE_META[type]
            const active = !hiddenTypes.has(type)
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                aria-label={`筛选知识类型：${meta.label}`}
                onClick={() => toggleType(type)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                  active
                    ? 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    : 'border-dashed border-slate-200 text-slate-400 opacity-60 dark:border-slate-700 dark:text-slate-500'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? meta.color : undefined, border: active ? undefined : `1px solid ${meta.color}` }}
                />
                {meta.label}
                <span className="tabular-nums text-slate-400 dark:text-slate-500">
                  {graph.stats.by_type[type]}
                </span>
              </button>
            )
          })}
          {hiddenTypes.size > 0 && (
            <button
              type="button"
              onClick={() => setHiddenTypes(new Set())}
              className="ml-auto text-xs text-sky-600 hover:underline dark:text-sky-400"
            >
              显示全部 {graph?.stats.nodes ?? ''} 个节点
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className={`kg-canvas${embedded ? ' kg-canvas-fluid' : ''} flex items-center justify-center text-sm text-slate-500`}>
          正在生成知识图谱…
        </div>
      ) : error ? (
        <div className={`kg-canvas${embedded ? ' kg-canvas-fluid' : ''} flex flex-col items-center justify-center gap-3 px-6 text-center`}>
          <p className="text-sm text-red-600 dark:text-red-400">知识图谱加载失败：{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              重新加载图谱
            </button>
          )}
        </div>
      ) : (
        <div ref={canvasRef} className={`kg-canvas${embedded ? ' kg-canvas-fluid' : ''}`}>
          <svg
            ref={svgRef}
            className={`kg-svg${panning ? ' is-dragging' : ''}`}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="知识图谱：展示笔记、单元、讲义、题目、前沿、资源与标签之间的关联"
            onPointerDown={onSvgPointerDown}
            onPointerMove={onSvgPointerMove}
            onPointerUp={onSvgPointerUp}
            onPointerCancel={onSvgPointerCancel}
          >
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
              <g>
                {visibleEdges.map((edge) => {
                  const source = overrides[edge.source] ?? layout.positions[edge.source]
                  const target = overrides[edge.target] ?? layout.positions[edge.target]
                  if (!source || !target) return null
                  const active =
                    Boolean(selectedNodeId) &&
                    (edge.source === selectedNodeId || edge.target === selectedNodeId)
                  const fade = dimmed(edge.source) || dimmed(edge.target)
                  return (
                    <line
                      key={edge.id}
                      className={`kg-edge${active ? ' is-active' : ''}`}
                      x1={source.x}
                      y1={source.y}
                      x2={target.x}
                      y2={target.y}
                      strokeWidth={(active ? 1.7 : 0.9) / transform.k}
                      strokeDasharray={
                        edge.relation === 'tagged'
                          ? `${2.5 / transform.k} ${4 / transform.k}`
                          : edge.relation === 'unresolved_link'
                            ? `${4 / transform.k} ${4 / transform.k}`
                            : undefined
                      }
                      opacity={active ? 0.95 : fade ? 0.07 : 0.55}
                    />
                  )
                })}
              </g>
              <g>
                {visibleNodes.map((node) => {
                  const point = overrides[node.id] ?? layout.positions[node.id]
                  if (!point) return null
                  const meta = NODE_TYPE_META[node.type]
                  const radius = nodeRadius(node)
                  const isSelected = node.id === selectedNodeId
                  const isHovered = node.id === hoveredId
                  const isMatch = Boolean(searchMatches?.has(node.id))
                  const faded = dimmed(node.id)
                  const focusNeighborCount = focus ? focus.size : 0
                  const showLabel =
                    isSelected ||
                    isHovered ||
                    isMatch ||
                    (Boolean(focus?.has(node.id)) && focusNeighborCount <= 13) ||
                    (LABEL_TYPES.has(node.type) && transform.k >= 1.18) ||
                    (node.type === 'tag' && node.degree >= 8 && transform.k >= 1.5) ||
                    transform.k >= 1.7
                  const ghost = node.type === 'unresolved'
                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${meta.label}：${node.title}`}
                      transform={`translate(${point.x} ${point.y})`}
                      style={{ cursor: isSelected ? 'pointer' : 'grab', outline: 'none' }}
                      opacity={faded ? 0.16 : 1}
                      onPointerDown={(event) => onNodePointerDown(event, node.id)}
                      onPointerEnter={() => setHoveredId(node.id)}
                      onPointerLeave={() =>
                        setHoveredId((current) => (current === node.id ? null : current))
                      }
                      onFocus={() => setHoveredId(node.id)}
                      onBlur={() =>
                        setHoveredId((current) => (current === node.id ? null : current))
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onSelectNode(node.id)
                        }
                      }}
                    >
                      <title>
                        {node.title}
                        {node.degree ? ` · ${node.degree} 条关联` : ''}
                      </title>
                      <circle r={Math.max(radius + 6, 13 / transform.k)} fill="transparent" />
                      {isSelected && (
                        <circle
                          r={radius + 4.5 / transform.k}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth={1.8 / transform.k}
                          opacity={0.9}
                        />
                      )}
                      {isHovered && !isSelected && (
                        <circle
                          r={radius + 2.8 / transform.k}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth={1.2 / transform.k}
                          opacity={0.55}
                        />
                      )}
                      <circle
                        r={radius}
                        fill={ghost ? 'var(--kg-bg)' : meta.color}
                        fillOpacity={ghost ? 1 : 0.92}
                        stroke={ghost ? meta.color : '#ffffff'}
                        strokeWidth={(ghost ? 1.5 : 1.2) / transform.k}
                        strokeDasharray={ghost ? `${2.5 / transform.k} ${2.5 / transform.k}` : undefined}
                      />
                      {showLabel && (
                        <text
                          className="kg-node-label"
                          textAnchor="middle"
                          y={radius + 4 + 10.5 / transform.k}
                          fontSize={10.5 / transform.k}
                        >
                          {node.label.length > 15
                            ? `${node.label.slice(0, 14).trimEnd()}…`
                            : node.label}
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            </g>
          </svg>

          {searchMiss && (
            <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
              <span className="rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-xs text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-400">
                没有匹配「{query.trim()}」的节点
              </span>
            </div>
          )}

          {visibleNodes.length === 0 && !searchMiss && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-500">
              当前筛选下没有可显示的节点
            </div>
          )}

          <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-0.5 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
            <button
              type="button"
              aria-label="放大图谱"
              title="放大"
              onClick={() => zoomCenter(1.25)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-base text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              +
            </button>
            <button
              type="button"
              aria-label="缩小图谱"
              title="缩小"
              onClick={() => zoomCenter(0.8)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-base text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              −
            </button>
            <button
              type="button"
              onClick={fitView}
              className="h-8 rounded-lg px-2.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              适应
            </button>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[10px] text-slate-500 backdrop-blur sm:block dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-400">
            点击节点查看关联 · 拖拽节点或画布 · 滚轮缩放
          </div>
        </div>
      )}
    </section>
  )
}
