import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '../../types'

export const GRAPH_WIDTH = 1360
export const GRAPH_HEIGHT = 760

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

const CLUSTERS: Record<string, Point> = {
  note: { x: 688, y: 392 },
  unit: { x: 446, y: 258 },
  lesson: { x: 946, y: 236 },
  question: { x: 842, y: 616 },
  frontier: { x: 1106, y: 432 },
  resource: { x: 372, y: 606 },
  unresolved: { x: 700, y: 176 },
}

function targetFor(node: KnowledgeGraphNode, hash: number): Point {
  const angle = ((hash % 3600) / 3600) * Math.PI * 2
  if (node.type === 'tag') {
    return {
      x: GRAPH_WIDTH / 2 + Math.cos(angle) * 392,
      y: GRAPH_HEIGHT / 2 + Math.sin(angle) * 208,
    }
  }
  const cluster = CLUSTERS[node.type] ?? { x: GRAPH_WIDTH / 2, y: GRAPH_HEIGHT / 2 }
  const radius = 64 + ((hash >>> 9) % 82)
  return {
    x: cluster.x + Math.cos(angle) * radius * 1.15,
    y: cluster.y + Math.sin(angle) * radius * 0.8,
  }
}

/**
 * Deterministic force-directed layout tuned for ~150-250 nodes. It runs once
 * per graph payload (not every frame) so interactions stay responsive and the
 * layout is stable across renders.
 */
export function layoutKnowledgeGraph(
  nodes: KnowledgeGraphNode[],
  edges: KnowledgeGraphEdge[],
): GraphLayout {
  if (nodes.length === 0) return { positions: {} }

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
    const target = targetFor(node, hash)
    tx[index] = target.x
    ty[index] = target.y
    const angle = ((hash >>> 17) % 3600) / 3600 * Math.PI * 2
    const radius = 20 + (hash % 46)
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

  const cx = GRAPH_WIDTH / 2
  const cy = GRAPH_HEIGHT / 2
  const iterations = count > 320 ? 200 : count > 200 ? 260 : 300
  const repulsion = count > 240 ? 9800 : 11600
  const damping = 0.82

  for (let step = 0; step < iterations; step += 1) {
    for (let i = 0; i < count; i += 1) {
      vx[i] *= damping
      vy[i] *= damping
    }

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = xs[j] - xs[i]
        const dy = ys[j] - ys[i]
        const distSq = Math.max(dx * dx + dy * dy, 36)
        const dist = Math.sqrt(distSq)
        const force = Math.min(repulsion / distSq, 6.5) / dist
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
      const desired = link.tagged ? 124 : 142
      const strength = link.tagged ? 0.013 : 0.02
      const force = (dist - desired) * strength
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      vx[i] += fx
      vy[i] += fy
      vx[j] -= fx
      vy[j] -= fy
    }

    for (let i = 0; i < count; i += 1) {
      vx[i] += (tx[i] - xs[i]) * 0.0048 + (cx - xs[i]) * 0.0009
      vy[i] += (ty[i] - ys[i]) * 0.0048 + (cy - ys[i]) * 0.0009
      vx[i] = Math.max(-14, Math.min(14, vx[i]))
      vy[i] = Math.max(-14, Math.min(14, vy[i]))
      xs[i] = Math.max(48, Math.min(GRAPH_WIDTH - 48, xs[i] + vx[i]))
      ys[i] = Math.max(42, Math.min(GRAPH_HEIGHT - 42, ys[i] + vy[i]))
    }
  }

  const positions: Record<string, Point> = {}
  nodes.forEach((node, index) => {
    positions[node.id] = { x: xs[index], y: ys[index] }
  })
  return { positions }
}
