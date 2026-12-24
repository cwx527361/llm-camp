import { useState } from 'react'
import { Icon } from '../Icon'

export interface VisualLabProps {
  task: string
  passed: boolean
  onComplete: () => Promise<void> | void
}

export function TaskBar({
  task,
  satisfied,
  passed,
  onComplete,
}: {
  task: string
  satisfied: boolean
  passed: boolean
  onComplete: () => Promise<void> | void
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function verify() {
    if (passed || busy) return
    if (!satisfied) {
      setMessage('还没达到目标条件，再调整一下参数或向量。')
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      await onComplete()
      setMessage('任务完成')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-semibold text-amber-800 dark:text-amber-200">试一试：</span>
          <span className="text-amber-900 dark:text-amber-100">{task}</span>
        </div>
        <button
          type="button"
          disabled={passed || busy}
          onClick={() => void verify()}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-white ${
            passed ? 'bg-emerald-600' : 'bg-amber-600 hover:bg-amber-500'
          } disabled:cursor-default`}
        >
          {passed ? (
            <span className="inline-flex items-center gap-1">
              已完成 <Icon name="check" size={13} />
            </span>
          ) : busy ? (
            '保存中…'
          ) : (
            '验证任务'
          )}
        </button>
      </div>
      {message && (
        <div className="mt-2 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
          {passed && <Icon name="check-circle" size={13} className="text-emerald-600 dark:text-emerald-400" />}
          {message}
        </div>
      )}
    </div>
  )
}
