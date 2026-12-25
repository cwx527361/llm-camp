import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '../../types'

export const DEFAULT_GRAPH_WIDTH = 640
export const DEFAULT_GRAPH_HEIGHT = 520

export interface Point {
  x: number
  y: number
}

export interface GraphLayout {
  positions: Record<string, Point>
}

function hashText(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const CLUSTER_ANCHORS: Record<string, Point> = {
  note: { x: 0.5, y: 0.5 },
  unit: { x: 0.31, y: 0.29 },
  lesson: { x: 0.74, y: 0.22 },
  question: { x: 0.63, y: 0.82 },
  frontier: { x: 0.84, y: 0.55 },
  resource: { x: 0.22, y: 0.78 },
  unresolved: { x: 0.5, y: 0.14 },
}

function targetFor(
  node: KnowledgeGraphNode,
  hash: number,
  width: number,
  height: number,
): Point {
  const angle = ((hash % 3600) / 3600) * Math.PI * 2
  const minDim = Math.min(width, height)
  if (node.type === 'tag') {
    return {
      x: width / 2 + Math.cos(angle) * width * 0.33,
      y: height / 2 + Math.sin(angle) * height * 0.34,
    }
  }
  const anchor = CLUSTER_ANCHORS[node.type] ?? { x: 0.5, y: 0.5 }
  const radius = minDim * (0.09 + ((hash >>> 9) % 100) / 100 * 0.11)
  return {
    x: anchor.x * width + Math.cos(angle) * radius * 1.1,
    y: anchor.y * height + Math.sin(angle) * radius * 0.85,
  }
}

/**
 * Deterministic force-directed layout tuned for ~150-250 nodes. Positions are
 * computed in the graph pane's own pixel space so node dots and labels keep a
 * comfortable on-screen size in the OpenWiki-style split layout.
 */
export function layoutKnowledgeGraph(
  nodes: KnowledgeGraphNode[],
  edges: KnowledgeGraphEdge[],
  width = DEFAULT_GRAPH_WIDTH,
  height = DEFAULT_GRAPH_HEIGHT,
): GraphLayout {
  if (nodes.length === 0) return { positions: {} }
  const w = Math.max(300, width)
  const h = Math.max(260, height)
  const minDim = Math.min(w, h)

  const count = nodes.length
  const indexById = new Map<string, number>()
  const xs = new Float64Array(count)
  const ys = new Float64Array(count)
  const vx = new Float64Array(count)
  const vy = new Float64Array(count)
  const tx = new Float64Array(count)
  const ty = new Float64Array(count)

  nodes.forEach((node, index) => {
    indexById.set(node.id, index)
    const hash = hashText(node.id)
    const target = targetFor(node, hash, w, h)
    tx[index] = target.x
    ty[index] = target.y
    const angle = ((hash >>> 17) % 3600) / 3600 * Math.PI * 2
    const radius = minDim * (0.03 + (hash % 50) / 100 * 0.08)
    xs[index] = target.x + Math.cos(angle) * radius
    ys[index] = target.y + Math.sin(angle) * radius
  })

  const links: Array<{ source: number; target: number; tagged: boolean }> = []
  for (const edge of edges) {
    const source = indexById.get(edge.source)
    const target = indexById.get(edge.target)
    if (source === undefined || target === undefined) continue
    links.push({ source, target, tagged: edge.relation === 'tagged' })
  }

  const cx = w / 2
  const cy = h / 2
  const iterations = count > 320 ? 170 : count > 200 ? 220 : 260
  const repulsion = minDim * minDim * (count > 240 ? 0.032 : 0.036)
  const damping = 0.82
  const maxVelocity = minDim * 0.024

  for (let step = 0; step < iterations; step += 1) {
    for (let i = 0; i < count; i += 1) {
      vx[i] *= damping
      vy[i] *= damping
    }

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = xs[j] - xs[i]
        const dy = ys[j] - ys[i]
        const distSq = Math.max(dx * dx + dy * dy, 16)
        const dist = Math.sqrt(distSq)
        const force = Math.min(repulsion / distSq, 5.2) / dist
        const fx = dx * force
        const fy = dy * force
        vx[i] -= fx
        vy[i] -= fy
        vx[j] += fx
        vy[j] += fy
      }
    }

    for (const link of links) {
      const i = link.source
      const j = link.target
      const dx = xs[j] - xs[i]
      const dy = ys[j] - ys[i]
      const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001)
      const desired = minDim * (link.tagged ? 0.12 : 0.15)
      const strength = link.tagged ? 0.014 : 0.022
      const force = (dist - desired) * strength
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      vx[i] += fx
      vy[i] += fy
      vx[j] -= fx
      vy[j] -= fy
    }

    for (let i = 0; i < count; i += 1) {
      vx[i] += (tx[i] - xs[i]) * 0.0052 + (cx - xs[i]) * 0.001
      vy[i] += (ty[i] - ys[i]) * 0.0052 + (cy - ys[i]) * 0.001
      vx[i] = Math.max(-maxVelocity, Math.min(maxVelocity, vx[i]))
      vy[i] = Math.max(-maxVelocity, Math.min(maxVelocity, vy[i]))
      xs[i] = Math.max(20, Math.min(w - 20, xs[i] + vx[i]))
      ys[i] = Math.max(18, Math.min(h - 18, ys[i] + vy[i]))
    }
  }

  const positions: Record<string, Point> = {}
  nodes.forEach((node, index) => {
    positions[node.id] = { x: xs[index], y: ys[index] }
  })
  return { positions }
}
