import { useMemo, useState } from 'react'
import { TaskBar, type VisualLabProps } from './TaskBar'

function parseLogits(text: string): number[] {
  return text
    .split(/[,，\s]+/)
    .map((part) => Number(part))
    .filter((value) => Number.isFinite(value))
}

function softmax(logits: number[], temperature: number): number[] {
  if (logits.length === 0) return []
  const scaled = logits.map((value) => value / Math.max(temperature, 0.01))
  const max = Math.max(...scaled)
  const exps = scaled.map((value) => Math.exp(value - max))
  const total = exps.reduce((sum, value) => sum + value, 0)
  return exps.map((value) => value / total)
}

export function SoftmaxTemperatureLab({ task, passed, onComplete }: VisualLabProps) {
  const [logitsText, setLogitsText] = useState('2, 1, 0')
  const [temperature, setTemperature] = useState(1)
  const logits = useMemo(() => parseLogits(logitsText), [logitsText])
  const probs = useMemo(() => softmax(logits, temperature), [logits, temperature])
  const maxProb = probs.length ? Math.max(...probs) : 0
  const satisfied = Math.abs(temperature - 0.5) <= 0.03 && maxProb > 0.65
  const colors = ['bg-sky-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500']

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-3">
        <div className="space-y-4">
          <div>
            <label htmlFor="softmax-logits" className="text-sm font-medium">
              Logits（逗号分隔）
            </label>
            <input
              id="softmax-logits"
              value={logitsText}
              onChange={(event) => setLogitsText(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-slate-500">
              {logits.map((value, index) => (
                <span key={index} className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                  z{index + 1} = {value}
                </span>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="softmax-temperature" className="flex justify-between text-sm font-medium">
              <span>温度 τ</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">
                {temperature.toFixed(2)}
              </span>
            </label>
            <input
              id="softmax-temperature"
              type="range"
              min={0.1}
              max={3}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
            <p className="mt-1 text-xs text-slate-500">
              τ 越小，分布越尖锐；τ 越大，分布越接近均匀。
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            <code>softmax(z/τ)_i = exp((z_i - max)/τ) / Σ exp((z_j - max)/τ)</code>
          </div>
        </div>

        <div className="md:col-span-2">
          {probs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700">
              请输入至少一个有效数字作为 logit。
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              {probs.map((prob, index) => (
                <div key={index}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      token {index} <span className="text-slate-400">（z={logits[index]}）</span>
                    </span>
                    <span className="tabular-nums font-medium">{(prob * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-5 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded transition-all duration-200 ${colors[index % colors.length]}`}
                      style={{ width: `${prob * 100}%` }}
                    />
                  </div>
                </div>
              ))}
              <div className="text-xs text-slate-500">
                最高概率：{(maxProb * 100).toFixed(1)}% · 概率和：
                {(probs.reduce((sum, value) => sum + value, 0) * 100).toFixed(1)}%
              </div>
            </div>
          )}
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
