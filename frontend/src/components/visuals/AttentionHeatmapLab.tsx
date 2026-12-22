import { useMemo, useState } from 'react'
import { TaskBar, type VisualLabProps } from './TaskBar'

function softmaxRow(row: number[]): number[] {
  const max = Math.max(...row)
  const exps = row.map((value) => Math.exp(value - max))
  const total = exps.reduce((sum, value) => sum + value, 0)
  return exps.map((value) => value / total)
}

function updateCell(
  setter: (updater: (current: number[][]) => number[][]) => void,
  row: number,
  col: number,
  value: number,
) {
  setter((current) =>
    current.map((values, r) =>
      r === row ? values.map((cell, c) => (c === col ? (Number.isFinite(value) ? value : 0) : cell)) : values,
    ),
  )
}

const INITIAL_Q = [
  [1.0, 0.0],
  [0.2, 0.3],
  [0.0, 1.0],
]
const INITIAL_K = [
  [0.8, 0.1],
  [0.3, 0.4],
  [0.2, 0.9],
]

export function AttentionHeatmapLab({ task, passed, onComplete }: VisualLabProps) {
  const [tokens, setTokens] = useState(['猫', '追', '球'])
  const [q, setQ] = useState<number[][]>(INITIAL_Q)
  const [k, setK] = useState<number[][]>(INITIAL_K)

  const scaledScores = useMemo(() => {
    const scale = Math.sqrt(q[0]?.length ?? 1)
    return q.map((qRow) =>
      k.map((kRow) => qRow.reduce((sum, value, d) => sum + value * kRow[d], 0) / scale),
    )
  }, [q, k])
  const weights = useMemo(() => scaledScores.map(softmaxRow), [scaledScores])
  const satisfied = (weights[1]?.[2] ?? 0) > 0.5

  return (
    <div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-sm font-medium">Token</div>
            <div className="flex gap-2">
              {tokens.map((token, index) => (
                <input
                  key={index}
                  aria-label={`Token ${index + 1}`}
                  value={token}
                  onChange={(event) =>
                    setTokens((current) =>
                      current.map((value, i) => (i === index ? event.target.value : value)),
                    )
                  }
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                />
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ['Query', q, setQ],
                ['Key', k, setK],
              ] as const
            ).map(([label, matrix, setter]) => (
              <div key={label}>
                <div className="mb-1 text-sm font-medium">{label} 向量（d=2）</div>
                <div className="space-y-1.5">
                  {matrix.map((row, r) => (
                    <div key={r} className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-xs text-slate-500">{tokens[r]}</span>
                      {row.map((cell, c) => (
                        <input
                          key={c}
                          aria-label={`${label} token ${r + 1} dim ${c + 1}`}
                          type="number"
                          step={0.1}
                          value={cell}
                          onChange={(event) =>
                            updateCell(setter, r, c, Number(event.target.value))
                          }
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-950"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            scores = q · k / √d_k，然后对每一行做 softmax；Q 的第 i 行表示“当前 token
            i 对其他 token 的关注程度”。
          </div>
        </div>

        <div>
          <div className="mb-2 text-sm font-medium">Attention 权重热力图</div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-xs font-normal text-slate-500">Q \ K</th>
                  {tokens.map((token, index) => (
                    <th key={index} className="p-2 font-medium">
                      {token || `K${index + 1}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weights.map((row, r) => (
                  <tr key={r}>
                    <th className="p-2 text-left text-xs font-normal text-slate-500">
                      {tokens[r] || `Q${r + 1}`}
                    </th>
                    {row.map((weight, c) => (
                      <td
                        key={c}
                        className="border border-white p-2 tabular-nums dark:border-slate-900"
                        style={{
                          backgroundColor: `rgba(2, 132, 199, ${0.08 + weight * 0.85})`,
                          color: weight > 0.45 ? '#fff' : undefined,
                        }}
                        title={`score = ${scaledScores[r][c].toFixed(3)}`}
                      >
                        {(weight * 100).toFixed(1)}%
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 text-xs text-slate-500">
            当前 token 1 → token 2 的权重：{((weights[1]?.[2] ?? 0) * 100).toFixed(1)}%（原始
            score: {(scaledScores[1]?.[2] ?? 0).toFixed(2)}）
          </div>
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
