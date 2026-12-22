import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/editor/editor.api'
import editorWorker from 'monaco-editor/editor/editor.worker?worker'
import 'monaco-editor/languages/definitions/python/register'
import { useEffect, useRef } from 'react'

// Use the locally installed Monaco bundle; never fetch the editor from a CDN.
;(self as unknown as { MonacoEnvironment: { getWorker: () => Worker } }).MonacoEnvironment = {
  getWorker: () => new editorWorker(),
}
loader.config({ monaco })

export default function CodeEditor({
  value,
  onChange,
  onRun,
}: {
  value: string
  onChange: (value: string) => void
  onRun: () => void
}) {
  const onRunRef = useRef(onRun)
  useEffect(() => {
    onRunRef.current = onRun
  }, [onRun])

  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')

  return (
    <Editor
      height="440px"
      defaultLanguage="python"
      theme={isDark ? 'vs-dark' : 'light'}
      value={value}
      onChange={(next) => onChange(next ?? '')}
      onMount={(editor, monacoInstance) => {
        editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
          onRunRef.current()
        })
      }}
      loading={<div className="p-4 text-sm text-slate-500">正在加载本地编辑器…</div>}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        lineHeight: 20,
        tabSize: 4,
        insertSpaces: true,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        padding: { top: 10 },
        renderLineHighlight: 'all',
      }}
    />
  )
}
