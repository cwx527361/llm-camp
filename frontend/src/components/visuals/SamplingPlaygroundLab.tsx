import { useMemo, useState } from 'react'
import { TaskBar, type VisualLabProps } from './TaskBar'

function softmax(logits: number[], temperature: number): number[] {
  if (logits.length === 0) return []
  const scaled = logits.map((value) => value / Math.max(temperature, 0.01))
  const max = Math.max(...scaled)
  const exps = scaled.map((value) => Math.exp(value - max))
  const total = exps.reduce((sum, value) => sum + value, 0)
  return exps.map((value) => value / total)
}

function applyTopK(probs: number[], k: number): number[] {
  if (k <= 0 || k >= probs.length) return [...probs]
  const keep = new Set(
    probs
      .map((prob, index) => ({ prob, index }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, k)
      .map((item) => item.index),
  )
  const next = probs.map((prob, index) => (keep.has(index) ? prob : 0))
  const total = next.reduce((sum, value) => sum + value, 0)
  return total > 0 ? next.map((value) => value / total) : next
}

function applyTopP(probs: number[], topP: number): number[] {
  if (topP >= 1) return [...probs]
  const ordered = probs
    .map((prob, index) => ({ prob, index }))
    .filter((item) => item.prob > 0)
    .sort((a, b) => b.prob - a.prob)
  const keep = new Set<number>()
  let cumulative = 0
  for (const item of ordered) {
    keep.add(item.index)
    cumulative += item.prob
    if (cumulative >= topP) break
  }
  const next = probs.map((prob, index) => (keep.has(index) ? prob : 0))
  const total = next.reduce((sum, value) => sum + value, 0)
  return total > 0 ? next.map((value) => value / total) : next
}

export function SamplingPlaygroundLab({ task, passed, onComplete }: VisualLabProps) {
  const [logitsText, setLogitsText] = useState('2, 1, 0, -1')
  const [temperature, setTemperature] = useState(1)
  const [topK, setTopK] = useState(3)
  const [topP, setTopP] = useState(1)
  const [lastSample, setLastSample] = useState<number | null>(null)
  const [sampleCounts, setSampleCounts] = useState<number[]>([0, 0, 0, 0])

  const logits = useMemo(
    () =>
      logitsText
        .split(/[,，\s]+/)
        .map((part) => Number(part))
        .filter((value) => Number.isFinite(value)),
    [logitsText],
  )
  const temperatureProbs = useMemo(() => softmax(logits, temperature), [logits, temperature])
  const topKProbs = useMemo(() => applyTopK(temperatureProbs, topK), [temperatureProbs, topK])
  const finalProbs = useMemo(() => applyTopP(topKProbs, topP), [topKProbs, topP])
  const candidates = finalProbs.filter((prob) => prob > 0).length
  const maxProb = finalProbs.length ? Math.max(...finalProbs) : 0
  const totalProb = finalProbs.reduce((sum, value) => sum + value, 0)
  const satisfied =
    topK === 2 && Math.abs(temperature - 0.5) < 0.001 && candidates === 2 && maxProb > 0.75
  const colors = ['bg-sky-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500']

  function sample() {
    if (finalProbs.length === 0) return
    let cursor = Math.random() * totalProb
    let picked = finalProbs.findIndex((prob) => prob > 0)
    for (let index = 0; index < finalProbs.length; index += 1) {
      cursor -= finalProbs[index]
      if (cursor <= 0 && finalProbs[index] > 0) {
        picked = index
        break
      }
    }
    setLastSample(picked)
    setSampleCounts((current) => {
      const base =
        current.length === finalProbs.length
          ? current
          : Array.from({ length: finalProbs.length }, () => 0)
      return base.map((value, index) => (index === picked ? value + 1 : value))
    })
  }

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-3">
        <div className="space-y-4">
          <div>
            <label htmlFor="sampling-logits" className="text-sm font-medium">
              Logits（逗号分隔）
            </label>
            <input
              id="sampling-logits"
              value={logitsText}
              onChange={(event) => {
                setLogitsText(event.target.value)
                setSampleCounts([])
                setLastSample(null)
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="sampling-temp" className="flex justify-between text-sm font-medium">
              <span>温度 τ</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">
                {temperature.toFixed(2)}
              </span>
            </label>
            <input
              id="sampling-temp"
              type="range"
              min={0.1}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
          </div>
          <div>
            <label htmlFor="sampling-topk" className="flex justify-between text-sm font-medium">
              <span>top-k</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">
                {topK} / {Math.max(1, logits.length)}
              </span>
            </label>
            <input
              id="sampling-topk"
              type="range"
              min={1}
              max={Math.max(1, logits.length)}
              step={1}
              value={Math.min(Math.max(1, topK), Math.max(1, logits.length))}
              onChange={(event) => setTopK(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
          </div>
          <div>
            <label htmlFor="sampling-topp" className="flex justify-between text-sm font-medium">
              <span>top-p</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">
                {topP.toFixed(2)}
              </span>
            </label>
            <input
              id="sampling-topp"
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={topP}
              onChange={(event) => setTopP(Number(event.target.value))}
              className="mt-2 w-full accent-sky-600"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          {finalProbs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700">
              请输入至少一个有效 logit。
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              {finalProbs.map((prob, index) => {
                const before = temperatureProbs[index] ?? 0
                const pruned = prob === 0
                return (
                  <div key={index} className={pruned ? 'opacity-45' : ''}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>
                        token {index} <span className="text-slate-400">（z={logits[index]}）</span>
                      </span>
                      <span className="tabular-nums">
                        {pruned ? `已截断（原 ${(before * 100).toFixed(1)}%）` : `${(prob * 100).toFixed(1)}%`}
                      </span>
                    </div>
                    <div className="h-5 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded transition-all duration-200 ${
                          pruned ? 'bg-slate-300 dark:bg-slate-700' : colors[index % colors.length]
                        }`}
                        style={{ width: `${prob * 100}%` }}
                      />
                    </div>
                  </div>
                )
              })}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                <span>
                  当前候选数：<strong>{candidates}</strong> · 最高概率：
                  <strong>{(maxProb * 100).toFixed(1)}%</strong> · 概率和：
                  {(totalProb * 100).toFixed(1)}%
                </span>
                <button
                  type="button"
                  onClick={sample}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  采样一次
                </button>
              </div>
              {lastSample !== null && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  最近采样：token {lastSample} · 次数分布：
                  {sampleCounts.map((count, index) => `#${index}:${count}`).join(' ')}
                </div>
              )}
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
