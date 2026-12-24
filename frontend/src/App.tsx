import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { DashboardPage } from './pages/DashboardPage'
import { ExperimentsPage } from './pages/ExperimentsPage'
import { HomePage } from './pages/HomePage'
import { LabDetailPage } from './pages/LabDetailPage'
import { LabsPage } from './pages/LabsPage'
import { KnowledgePage } from './pages/KnowledgePage'
import { LessonPage } from './pages/LessonPage'
import { MistakesPage } from './pages/MistakesPage'
import { ResourcesPage } from './pages/ResourcesPage'
import { ReviewPage } from './pages/ReviewPage'
import { RoadmapPage } from './pages/RoadmapPage'
import { SettingsPage } from './pages/SettingsPage'
import { SpaceDetailPage } from './pages/SpaceDetailPage'
import { SpacesPage } from './pages/SpacesPage'
import { TutorPage } from './pages/TutorPage'
import { UnitPage } from './pages/UnitPage'
import { UnitsPage } from './pages/UnitsPage'

type NavItem = { to: string; label: string; end?: boolean }

const NAV: NavItem[] = [
  { to: '/', label: '首页', end: true },
  { to: '/dashboard', label: '仪表盘' },
  { to: '/spaces', label: '学习空间' },
  { to: '/roadmap', label: '学习路线' },
  { to: '/knowledge', label: '知识库' },
  { to: '/resources', label: '资源库' },
  { to: '/units', label: '单元' },
  { to: '/review', label: '复习' },
  { to: '/mistakes', label: '错题本' },
  { to: '/labs', label: '实验室' },
  { to: '/tutor', label: 'AI 助教' },
  { to: '/interview', label: '模拟面试' },
  { to: '/frontier', label: '前沿雷达' },
  { to: '/settings', label: '设置' },
]

type Health = { status: string; version: string; db: string }

function useHealth() {
  return useQuery<Health>({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health')
      if (!res.ok) throw new Error('health check failed')
      return (await res.json()) as Health
    },
    refetchInterval: 30_000,
  })
}

function Placeholder({ title }: { title: string }) {
  return (
    <section className="p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">该模块将在后续里程碑按对应 spec 实现。</p>
    </section>
  )
}

export default function App() {
  const { data: health } = useHealth()
  const [dark, setDark] = useState(() => localStorage.getItem('llmc-theme') === 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('llmc-theme', dark ? 'dark' : 'light')
  }, [dark])

  return (
    <div className="flex min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <Link to="/" aria-label="LLM Camp 首页" className="flex items-center gap-2.5">
          <img
            src="/logo-mark.svg"
            alt=""
            className="h-10 w-10 shrink-0 rounded-[10px] shadow-sm"
          />
          <div className="min-w-0">
            <div className="truncate text-lg font-extrabold leading-tight tracking-tight">
              LLM Camp
            </div>
            <div className="truncate text-[11px] text-slate-500">个人学习空间 · 知识沉淀</div>
          </div>
        </Link>
        <nav className="mt-6 flex flex-col gap-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded px-2 py-1.5 text-sm ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setDark((v) => !v)}
          className="mt-6 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700"
        >
          {dark ? '切到浅色' : '切到深色'}
        </button>
        <div className="mt-auto pt-6 text-[11px] leading-relaxed text-slate-400">
          数据保存在本机 data/，仅监听 127.0.0.1。
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-6 py-3 text-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
          <Link to="/" className="flex items-center gap-2 font-medium">
            <img src="/logo-mark.svg" alt="" className="h-5 w-5 rounded-md" />
            LLM Camp
          </Link>
          <span className="flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                health?.status === 'ok' ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {health ? `v${health.version} · db ${health.db}` : 'connecting...'}
          </span>
        </header>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="/spaces" element={<SpacesPage />} />
          <Route path="/spaces/:spaceId" element={<SpaceDetailPage />} />
          <Route path="/resources" element={<ResourcesPage />} />
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/units" element={<UnitsPage />} />
          <Route path="/units/:slug" element={<UnitPage />} />
          <Route path="/lessons/:lessonId" element={<LessonPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/mistakes" element={<MistakesPage />} />
          <Route path="/labs" element={<LabsPage />} />
          <Route path="/labs/experiments" element={<ExperimentsPage />} />
          <Route path="/labs/:id" element={<LabDetailPage />} />
          <Route path="/tutor" element={<TutorPage />} />
          <Route path="/interview" element={<Placeholder title="模拟面试" />} />
          <Route path="/frontier" element={<Placeholder title="前沿雷达" />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  )
}
