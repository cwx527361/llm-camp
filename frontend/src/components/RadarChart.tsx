import type { RadarRow } from '../types'

const VIEW_WIDTH = 360
const VIEW_HEIGHT = 300
const CENTER_X = VIEW_WIDTH / 2
const CENTER_Y = 150
const RADIUS = 95

function pointAt(index: number, count: number, scale: number): [number, number] {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / count
  return [
    CENTER_X + Math.cos(angle) * RADIUS * scale,
    CENTER_Y + Math.sin(angle) * RADIUS * scale,
  ]
}

function polygonPoints(count: number, scale: number): string {
  return Array.from({ length: count }, (_, index) => pointAt(index, count, scale).join(','))
    .join(' ')
}

export function RadarChart({ rows }: { rows: RadarRow[] }) {
  if (rows.length === 0) return null
  const count = rows.length
  const dataPoints = rows
    .map((row, index) => pointAt(index, count, Math.max(0.04, row.value / 100)).join(','))
    .join(' ')

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className="h-auto w-full max-w-md"
      role="img"
      aria-label="六维能力雷达图"
    >
      {[0.25, 0.5, 0.75, 1].map((scale) => (
        <polygon
          key={scale}
          points={polygonPoints(count, scale)}
          className="fill-none stroke-slate-200 dark:stroke-slate-800"
          strokeWidth={1}
        />
      ))}
      {rows.map((row, index) => {
        const [x, y] = pointAt(index, count, 1)
        return (
          <line
            key={row.key}
            x1={CENTER_X}
            y1={CENTER_Y}
            x2={x}
            y2={y}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth={1}
          />
        )
      })}
      <polygon
        points={dataPoints}
        className="fill-sky-500/25 stroke-sky-500"
        strokeWidth={2}
      />
      {rows.map((row, index) => {
        const [x, y] = pointAt(index, count, 1)
        const dx = x - CENTER_X
        const dy = y - CENTER_Y
        const labelX = CENTER_X + dx * 1.28
        const labelY = CENTER_Y + dy * 1.28 + 4
        const anchor = Math.abs(dx) < 8 ? 'middle' : dx > 0 ? 'start' : 'end'
        return (
          <text
            key={row.key}
            x={labelX}
            y={labelY}
            textAnchor={anchor}
            className="fill-slate-600 text-[11px] dark:fill-slate-300"
          >
            {row.label} · {Math.round(row.value)}%
          </text>
        )
      })}
      {rows.map((row, index) => {
        const [x, y] = pointAt(index, count, Math.max(0.04, row.value / 100))
        return <circle key={row.key} cx={x} cy={y} r={3} className="fill-sky-500" />
      })}
    </svg>
  )
}
