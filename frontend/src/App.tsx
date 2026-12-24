import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon } from './components/Icon'
import { DashboardPage } from './pages/DashboardPage'
import { AiInterviewPage } from './pages/AiInterviewPage'
import { AiInterviewReportPage } from './pages/AiInterviewReportPage'
import { AiInterviewRoomPage } from './pages/AiInterviewRoomPage'
import { ExperimentsPage } from './pages/ExperimentsPage'
import { HomePage } from './pages/HomePage'
import { FrontierPage } from './pages/FrontierPage'
import { InterviewPage } from './pages/InterviewPage'
import { InterviewReportPage } from './pages/InterviewReportPage'
import { InterviewRoomPage } from './pages/InterviewRoomPage'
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

type NavItem = { to: string; label: string; icon: string; end?: boolean }

const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: '首页', icon: 'home', end: true },
  { to: '/dashboard', label: '仪表盘', icon: 'dashboard' },
  { to: '/spaces', label: '学习空间', icon: 'map' },
  { to: '/knowledge', label: '知识库', icon: 'network' },
  { to: '/labs', label: '实验室', icon: 'flask' },
  { to: '/tutor', label: 'AI 助教', icon: 'chat' },
]

const STUDY_NAV: NavItem[] = [
  { to: '/roadmap', label: '学习路线', icon: 'compass' },
  { to: '/units', label: '单元', icon: 'blocks' },
  { to: '/resources', label: '资源库', icon: 'book' },
  { to: '/review', label: '复习', icon: 'target' },
  { to: '/mistakes', label: '错题本', icon: 'x-circle' },
]

const ADVANCED_NAV: NavItem[] = [
  { to: '/interview', label: '模拟面试', icon: 'trophy' },
  { to: '/frontier', label: '前沿雷达', icon: 'sparkles' },
]

const primaryLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
      : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
  }`

function NavGroup({
  label,
  icon,
  items,
  pathname,
}: {
  label: string
  icon: string
  items: NavItem[]
  pathname: string
}) {
  const hasActive = items.some(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  )
  const [open, setOpen] = useState(hasActive)

  useEffect(() => {
    if (hasActive) setOpen(true)
  }, [hasActive])

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
          hasActive
            ? 'text-slate-900 dark:text-slate-100'
            : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
        }`}
      >
        <Icon name={icon} size={17} />
        <span>{label}</span>
        <Icon
          name="chevron-down"
          size={14}
          className={`ml-auto opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2.5 dark:border-slate-800">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                  isActive
                    ? 'bg-sky-50 font-medium text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                    : 'text-slate-500 hover:bg-white hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`
              }
            >
              <Icon name={item.icon} size={15} />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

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

export default function App() {
  const { data: health } = useHealth()
  const [dark, setDark] = useState(() => localStorage.getItem('llmc-theme') === 'dark')
  const location = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('llmc-theme', dark ? 'dark' : 'light')
  }, [dark])

  return (
    <div className="flex min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <Link to="/" aria-label="LLM Camp 首页" className="flex items-center gap-2.5 px-1 py-1">
          <img
            src="/logo-mark.svg"
            alt=""
            className="h-10 w-10 shrink-0 rounded-[11px] shadow-sm"
          />
          <div className="min-w-0">
            <div className="truncate text-[17px] font-extrabold leading-tight tracking-tight">
              LLM Camp
            </div>
            <div className="truncate text-[10px] text-slate-500">个人学习空间 · 知识沉淀</div>
          </div>
        </Link>

        <nav aria-label="主导航" className="mt-5 flex flex-col gap-0.5">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            工作台
          </div>
          {PRIMARY_NAV.slice(0, 4).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={primaryLinkClass}
            >
              <Icon name={item.icon} size={17} />
              {item.label}
            </NavLink>
          ))}
          <div className="mx-2 my-2 h-px bg-slate-200 dark:bg-slate-800" />
          {PRIMARY_NAV.slice(4).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={primaryLinkClass}
            >
              <Icon name={item.icon} size={17} />
              {item.label}
            </NavLink>
          ))}
          <div className="mx-2 my-2 h-px bg-slate-200 dark:bg-slate-800" />
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            学习工具
          </div>
          <NavGroup label="学习与复习" icon="layers" items={STUDY_NAV} pathname={location.pathname} />
          <NavGroup label="面试与前沿" icon="sparkles" items={ADVANCED_NAV} pathname={location.pathname} />
        </nav>

        <div className="mt-auto space-y-2 pt-5">
          <NavLink to="/settings" className={primaryLinkClass}>
            <Icon name="settings" size={17} />
            设置
          </NavLink>
          <button
            type="button"
            aria-label={dark ? '切到浅色' : '切到深色'}
            onClick={() => setDark((value) => !value)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white/70 px-3 py-2 text-xs text-slate-500 transition hover:border-slate-300 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
          >
            <span className="inline-flex items-center gap-2">
              <Icon name={dark ? 'sun' : 'moon'} size={15} />
              {dark ? '浅色模式' : '深色模式'}
            </span>
            <span className="text-[10px] text-slate-400">切换</span>
          </button>
          <div className="px-1 text-[11px] leading-relaxed text-slate-400">
            数据保存在本机 data/，仅监听 127.0.0.1。
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/85 px-6 text-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex items-center gap-2 text-slate-500">
            <Icon name="spark" size={15} className="text-sky-500" />
            <span className="font-medium text-slate-700 dark:text-slate-200">个人学习空间</span>
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>
            <span className="hidden text-xs text-slate-400 sm:inline">学习 · 实作 · 知识沉淀</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/60 px-2.5 py-1 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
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
          <Route path="/interview/ai" element={<AiInterviewPage />} />
          <Route path="/interview/ai/:sessionId/report" element={<AiInterviewReportPage />} />
          <Route path="/interview/ai/:sessionId" element={<AiInterviewRoomPage />} />
          <Route path="/interview" element={<InterviewPage />} />
          <Route path="/interview/:sessionId/report" element={<InterviewReportPage />} />
          <Route path="/interview/:sessionId" element={<InterviewRoomPage />} />
          <Route path="/frontier" element={<FrontierPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  )
}
