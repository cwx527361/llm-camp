import { useState } from 'react'
import { TaskBar, type VisualLabProps } from './TaskBar'

function formatBytes(bytes: number): string {
  const mb = bytes / 1024 / 1024
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${mb.toFixed(2)} MB`
}

function NumberField({
  label,
  value,
  onChange,
  min = 1,
  max,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
}) {
  return (
    <label className="block text-xs text-slate-500">
      {label}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value)
          onChange(Number.isFinite(next) ? next : min)
        }}
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
      />
    </label>
  )
}

export function KVCacheCalculatorLab({ task, passed, onComplete }: VisualLabProps) {
  const [batch, setBatch] = useState(1)
  const [seqLen, setSeqLen] = useState(2048)
  const [layers, setLayers] = useState(24)
  const [heads, setHeads] = useState(8)
  const [kvHeads, setKvHeads] = useState(4)
  const [headDim, setHeadDim] = useState(128)
  const [bytesPerValue, setBytesPerValue] = useState(2)
  const [kvLoraRank, setKvLoraRank] = useState(512)
  const [ropeDim, setRopeDim] = useState(64)

  const positive = (value: number) => Math.max(1, Math.floor(value))
  const b = positive(batch)
  const s = positive(seqLen)
  const l = positive(layers)
  const h = positive(heads)
  const kvh = positive(kvHeads)
  const d = positive(headDim)
  const bpe = positive(bytesPerValue)
  const lora = positive(kvLoraRank)
  const rope = positive(ropeDim)

  const base = s * l * d * bpe
  const mha = 2 * b * base * h
  const gqa = 2 * b * base * kvh
  const mqa = 2 * b * base
  const mla = b * s * l * (lora + rope) * bpe
  const ratio = (value: number) => (mha ? value / mha : 0)
  const satisfied = h === 8 && kvh === 2 && Math.abs(ratio(gqa) - 0.25) < 0.0001

  const rows = [
    {
      method: 'MHA',
      heads: `${h} 个 KV 头`,
      formula: '2 · B · S · L · h · d · bytes',
      bytes: mha,
    },
    {
      method: 'GQA（当前）',
      heads: `${kvh} 个 KV 头`,
      formula: '2 · B · S · L · h_kv · d · bytes',
      bytes: gqa,
    },
    {
      method: 'MQA',
      heads: '1 个 KV 头',
      formula: '2 · B · S · L · 1 · d · bytes',
      bytes: mqa,
    },
    {
      method: 'MLA（估算）',
      heads: '压缩 latent + RoPE key',
      formula: 'B · S · L · (r + d_rope) · bytes',
      bytes: mla,
    },
  ]

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <NumberField label="batch（B）" value={batch} onChange={setBatch} />
        <NumberField label="序列长 S" value={seqLen} onChange={setSeqLen} />
        <NumberField label="层数 L" value={layers} onChange={setLayers} />
        <NumberField label="Q 总头数 h" value={heads} onChange={setHeads} />
        <NumberField label="KV 头数 h_kv" value={kvHeads} onChange={setKvHeads} />
        <NumberField label="head_dim d" value={headDim} onChange={setHeadDim} />
        <NumberField label="每元素字节 bytes" value={bytesPerValue} onChange={setBytesPerValue} />
        <NumberField label="MLA latent r" value={kvLoraRank} onChange={setKvLoraRank} />
        <NumberField label="MLA RoPE 维数" value={ropeDim} onChange={setRopeDim} />
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
            <tr>
              <th className="py-2 pr-3">方案</th>
              <th className="py-2 pr-3">结构</th>
              <th className="py-2 pr-3">公式</th>
              <th className="py-2 pr-3">KV Cache</th>
              <th className="py-2">相对 MHA</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.method}
                className="border-b border-slate-100 last:border-0 dark:border-slate-800"
              >
                <td className="py-2 pr-3 font-medium">{row.method}</td>
                <td className="py-2 pr-3 text-xs text-slate-500">{row.heads}</td>
                <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{row.formula}</td>
                <td className="py-2 pr-3 tabular-nums">{formatBytes(row.bytes)}</td>
                <td className="py-2 tabular-nums text-slate-500">
                  {(ratio(row.bytes) * 100).toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 text-xs text-slate-500">
        GQA = {formatBytes(gqa)}，MHA = {formatBytes(mha)}；MLA 按每个 token
        只缓存压缩 latent（{lora}）和 RoPE key（{rope}）估算，不含额外开销。
      </div>
      <TaskBar
        task={task}
        satisfied={satisfied}
        passed={passed}
        onComplete={onComplete}
      />
    </div>
  )
}
