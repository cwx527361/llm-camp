import type { ToolCall } from '../../types'

export interface ToolCallSnapshot {
  index?: number
  id?: string
  name?: string
  arguments?: string
}

/**
 * Merge a server-built tool-call snapshot into a message's call list.
 * The backend emits the accumulated arguments after every streamed delta, so
 * replacing the call at `index` keeps the UI idempotent.
 */
export function mergeToolCallSnapshot(
  calls: ToolCall[] | undefined,
  snapshot: ToolCallSnapshot,
): ToolCall[] {
  const index =
    typeof snapshot.index === 'number' && snapshot.index >= 0 ? snapshot.index : 0
  const next = (calls ?? []).map((call) => ({ ...call }))
  while (next.length <= index) next.push({ name: '', arguments: '' })
  const current = next[index]
  if (snapshot.id) current.id = snapshot.id
  if (snapshot.name) current.name = snapshot.name
  if (typeof snapshot.arguments === 'string') current.arguments = snapshot.arguments
  next[index] = current
  return next
}
