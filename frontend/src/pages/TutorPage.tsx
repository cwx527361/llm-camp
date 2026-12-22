import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiGet } from '../api'
import { ChatPanel } from '../components/tutor/ChatPanel'
import { DraftsPanel } from '../components/tutor/DraftsPanel'
import { GeneratePanel } from '../components/tutor/GeneratePanel'
import { GradeOralPanel } from '../components/tutor/GradeOralPanel'
import { StudyPlanPanel } from '../components/tutor/StudyPlanPanel'
import { TutorStatusBar } from '../components/tutor/TutorStatusBar'
import type { RoadmapResponse, UnitSummary } from '../types'
import { TRACK_ORDER } from '../types'

type TutorMode = 'chat' | 'generate' | 'grade' | 'plan' | 'drafts'

const TABS: { id: TutorMode; label: string; hint: string }[] = [
  { id: 'chat', label: '答疑', hint: '带本地引用的流式问答' },
  { id: 'generate', label: '出题', hint: '生成变式题草稿' },
  { id: 'grade', label: '口述批改', hint: 'rubric 分维度评分' },
  { id: 'plan', label: '学习建议', hint: '20 分钟今日计划' },
  { id: 'drafts', label: '草稿箱', hint: '审核 / 采纳 / 丢弃' },
]

export function TutorPage() {
  const [mode, setMode] = useState<TutorMode>('chat')
  const { data: roadmap } = useQuery<RoadmapResponse>({
    queryKey: ['roadmap'],
    queryFn: () => apiGet('/api/roadmap'),
  })

  const units: UnitSummary[] = roadmap
    ? [...roadmap.tracks.flatMap((track) => track.units)].sort(
        (a, b) =>
          (TRACK_ORDER[a.track] ?? 9) - (TRACK_ORDER[b.track] ?? 9) ||
          a.stage - b.stage ||
          a.order - b.order,
      )
    : []

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold">AI 助教</h1>
        <p className="mt-1 text-sm text-slate-500">
          使用本地 LM Studio（OpenAI 兼容端点）答疑、出题、批改与规划；不可用时不影响学习/复习/测验。
        </p>
      </header>

      <TutorStatusBar />

      <nav className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`rounded-lg px-3 py-2 text-left text-sm transition ${
              mode === tab.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={tab.hint}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {mode === 'chat' && <ChatPanel units={units} />}
      {mode === 'generate' && (
        <GeneratePanel units={units} onOpenDrafts={() => setMode('drafts')} />
      )}
      {mode === 'grade' && <GradeOralPanel />}
      {mode === 'plan' && <StudyPlanPanel />}
      {mode === 'drafts' && <DraftsPanel />}
    </div>
  )
}
