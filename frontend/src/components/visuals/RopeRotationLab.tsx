import { useState } from 'react'
import { TaskBar, type VisualLabProps } from './TaskBar'

const CENTER_X = 160
const CENTER_Y = 130
const RADIUS = 86

function endpoint(angleDeg: number, radius: number): [number, number] {
  const radians = (angleDeg * Math.PI) / 180
  return [CENTER_X + Math.cos(radians) * radius, CENTER_Y - Math.sin(radians) * radius]
}

export function RopeRotationLab({ task, passed, onComplete }: VisualLabProps) {
  const [pos, setPos] = useState(1)
  const [thetaDeg, setThetaDeg] = useState(30)
  const angle = pos * thetaDeg
  const satisfied = pos === 3 && thetaDeg === 60
  const [px, py] = endpoint(angle, RADIUS)
  const normalized = ((angle % 360) + 360) % 360

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-5">
          <div>
            <label htmlFor="rope-pos" className="flex justify-between text-sm font-medium">
              <span>位置 pos（m）</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">{pos}</span>
            </label>
            <input
              id="rope-pos"
              type="range"
              min={0}
              max={8}
              step={1}
              value={pos}
              onChange={(event) => setPos(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
          </div>
          <div>
            <label htmlFor="rope-theta" className="flex justify-between text-sm font-medium">
              <span>基础角 θ（度）</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">{thetaDeg}°</span>
            </label>
            <input
              id="rope-theta"
              type="range"
              min={0}
              max={90}
              step={5}
              value={thetaDeg}
              onChange={(event) => setThetaDeg(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/50">
            <div className="font-medium">
              angle(m) = m · θ = {pos} × {thetaDeg}° ={' '}
              <span className="text-sky-600 dark:text-sky-400">{angle}°</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              等价旋转角：{normalized}° · 单位向量 (1, 0) → (
              {Math.cos((angle * Math.PI) / 180).toFixed(3)},{' '}
              {-Math.sin((angle * Math.PI) / 180) < 0 ? '' : '+'}
              {(-Math.sin((angle * Math.PI) / 180)).toFixed(3)})
            </div>
            <p className="mt-2 text-xs text-slate-500">
              本实验把 RoPE 的某个二维子空间简化为 constant frequency；真实 RoPE 的
              频率是 base^(-2i/d)，不同维度以不同速度旋转，但“位置 × 角度”的形式相同。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs text-slate-500">
            {Array.from({ length: 9 }, (_, index) => (
              <div
                key={index}
                className={`rounded border px-2 py-1 ${
                  index === pos
                    ? 'border-sky-400 bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-200'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                m={index} · {(index * thetaDeg) % 360}°
              </div>
            ))}
          </div>
        </div>

        <div>
          <svg
            viewBox="0 0 320 260"
            className="h-auto w-full rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950"
            role="img"
            aria-label="RoPE 旋转向量图"
          >
            <line
              x1={CENTER_X - 120}
              y1={CENTER_Y}
              x2={CENTER_X + 120}
              y2={CENTER_Y}
              className="stroke-slate-200 dark:stroke-slate-800"
            />
            <line
              x1={CENTER_X}
              y1={CENTER_Y - 110}
              x2={CENTER_X}
              y2={CENTER_Y + 110}
              className="stroke-slate-200 dark:stroke-slate-800"
            />
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r={RADIUS}
              className="fill-none stroke-slate-200 dark:stroke-slate-800"
            />
            {Array.from({ length: 9 }, (_, index) => {
              const [x, y] = endpoint(index * thetaDeg, RADIUS)
              return (
                <line
                  key={index}
                  x1={CENTER_X}
                  y1={CENTER_Y}
                  x2={x}
                  y2={y}
                  className="stroke-slate-300 dark:stroke-slate-700"
                  strokeWidth={1}
                />
              )
            })}
            <line
              x1={CENTER_X}
              y1={CENTER_Y}
              x2={px}
              y2={py}
              className="stroke-sky-500"
              strokeWidth={2.5}
            />
            <circle cx={px} cy={py} r={4} className="fill-sky-500" />
            <text x={px + 6} y={py - 6} className="fill-sky-600 text-[11px] dark:fill-sky-300">
              m={pos} ({angle}°)
            </text>
            <circle cx={CENTER_X} cy={CENTER_Y} r={2.5} className="fill-slate-500" />
          </svg>
          <TaskBar
            task={task}
            satisfied={satisfied}
            passed={passed}
            onComplete={onComplete}
          />
        </div>
      </div>
    </div>
  )
}
