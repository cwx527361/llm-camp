import { useState } from 'react'
import type { ToolCall } from '../../types'
import { Icon } from '../Icon'

function formatToolArguments(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2)
  } catch {
    return raw
  }
}

function ReasoningBlock({ text, pending }: { text: string; pending?: boolean }) {
  // Keep the trace visible by default (live and restored history); it stays
  // scroll-capped and can be collapsed by the reader.
  const [open, setOpen] = useState(true)

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-800/60"
      >
        <Icon
          name="sparkles"
          size={14}
          className={`shrink-0 text-sky-600 dark:text-sky-400${
            pending ? ' animate-pulse' : ''
          }`}
        />
        <span>思考过程</span>
        <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
          {text.length} 字
        </span>
        <span className="ml-auto inline-flex items-center gap-2">
          {pending && (
            <span className="text-[11px] font-normal text-sky-600 dark:text-sky-400">
              生成中…
            </span>
          )}
          <Icon
            name="chevron-down"
            size={14}
            className={`shrink-0 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>
      {open && (
        <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words border-t border-slate-200 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
          {text}
        </div>
      )}
    </div>
  )
}

export function ToolCallsBlock({
  calls,
  pending,
}: {
  calls: ToolCall[]
  pending?: boolean
}) {
  if (calls.length === 0) return null
  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300">
        <Icon
          name="terminal"
          size={14}
          className="shrink-0 text-sky-600 dark:text-sky-400"
        />
        <span>工具调用</span>
        <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
          {calls.length} 个
        </span>
        {pending && (
          <span className="ml-auto text-[11px] font-normal text-sky-600 dark:text-sky-400">
            参数生成中…
          </span>
        )}
      </div>
      <div className="space-y-2 border-t border-slate-200 p-2.5 dark:border-slate-800">
        {calls.map((call, index) => {
          const args = formatToolArguments(call.arguments)
          return (
            <div
              key={call.id || `tool-${index}`}
              className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="font-mono text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  {call.name || '工具'}
                </span>
                {call.id && (
                  <span className="ml-auto truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    {call.id}
                  </span>
                )}
              </div>
              {args && (
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all border-t border-slate-100 bg-slate-50 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                  {args}
                </pre>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Model trace shown before the final answer: collapsible reasoning text plus
 * the tool calls requested by the model. Reasoning opens expanded so live and
 * restored conversations both surface the model's thinking.
 */
export function AssistantTrace({
  reasoning,
  toolCalls,
  pending,
}: {
  reasoning?: string
  toolCalls?: ToolCall[]
  pending?: boolean
}) {
  const hasReasoning = Boolean(reasoning?.trim())
  const hasTools = Boolean(toolCalls && toolCalls.length > 0)
  if (!hasReasoning && !hasTools) return null
  return (
    <>
      {hasReasoning && <ReasoningBlock text={reasoning ?? ''} pending={pending} />}
      {hasTools && <ToolCallsBlock calls={toolCalls ?? []} pending={pending} />}
    </>
  )
}
