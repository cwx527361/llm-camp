import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SpaceDetailPage } from './pages/SpaceDetailPage'
import { SpacesPage } from './pages/SpacesPage'
import type {
  FrameworkInfo,
  LearningSpace,
  LaneInfo,
  MasteryLevel,
  SpacesResponse,
} from './types'

const lanesMeta: Record<string, LaneInfo> = {
  theory: {
    code: 'T',
    name: '理论线',
    question: '懂：Why / What',
    description: '原理、数学、协议与取舍。',
  },
  lab: {
    code: 'L',
    name: '实验落地线',
    question: '练：How / Verify',
    description: '最小可运行实验与对照。',
  },
  engineering: {
    code: 'E',
    name: '工程实践线',
    question: '做成品：Build / Ship / Run',
    description: '真实项目交付与复盘。',
  },
}

const frameworkMeta: LaneInfo = {
  code: 'F',
  name: '工具与框架辅线',
  question: '会用 / 会选 / 会排错',
  description: '工具与框架按需即用即学。',
}

const masteryLevels: MasteryLevel[] = [
  { key: 'aware', label: '认识', description: '知道它是什么' },
  { key: 'understand', label: '理解', description: '能解释原理' },
  { key: 'do', label: '会做', description: '能复现最小示例' },
  { key: 'deliver', label: '会交付', description: '能通过验收' },
  { key: 'transfer', label: '会迁移 / 会教', description: '能选型排错并讲清' },
]

const mcp: FrameworkInfo = {
  id: 'mcp-sdk',
  name: 'MCP Python SDK',
  kind: 'sdk',
  summary: '把本地能力暴露为 MCP 工具。',
  official_url: 'https://modelcontextprotocol.io/',
  used_by_spaces: ['agent-engineering'],
}

const a2a: FrameworkInfo = {
  id: 'a2a-sdk',
  name: 'A2A Protocol / SDK',
  kind: 'protocol-sdk',
  summary: 'Agent-to-Agent 任务委派。',
  official_url: 'https://a2a-protocol.org/',
  used_by_spaces: ['agent-engineering'],
}

const llmCore: LearningSpace = {
  id: 'llm-core',
  name: 'LLM 核心',
  icon: 'core',
  kind: 'core',
  status: 'active',
  order: 1,
  tagline: '从 Transformer 直觉到预训练与对齐。',
  goal: '理解大模型核心结构与训练推理原理。',
  audience: '想系统掌握 LLM 的学习者。',
  estimated_weeks: 10,
  prerequisites: [],
  related_spaces: ['agent-engineering'],
  outcomes: ['能解释 Attention 与 GQA', '能运行 MiniMind 实验'],
  lanes: {
    theory: { summary: 'Transformer 原理、训练目标与推理理论。', outcomes: ['能推导注意力公式'] },
    lab: { summary: '实验室、代码判分与对照实验。', outcomes: ['通过 code-attention'] },
    engineering: { summary: '可复现训练与评测项目。', outcomes: ['交付训练复盘'] },
  },
  toolkit_refs: ['pytorch', 'minimind'],
  frameworks: [
    {
      id: 'pytorch',
      name: 'PyTorch',
      kind: 'framework',
      summary: '张量、自动求导与训练。',
      official_url: 'https://pytorch.org/',
      used_by_spaces: ['llm-core'],
    },
  ],
  framework_count: 1,
  progress: {
    curriculum_available: true,
    items: 18,
    completed_items: 2,
    percent: 11,
    units: 10,
    completed_units: 1,
    lessons: 8,
    completed_lessons: 1,
  },
  prerequisites_info: [],
  related_info: [
    {
      id: 'agent-engineering',
      name: 'Agent 工程',
      icon: 'bot',
      kind: 'domain',
      status: 'planned',
      order: 2,
      tagline: '把模型变成会用工具、能循环、可评测的 Agent。',
    },
  ],
  lane_summaries: {
    theory: 'Transformer 原理、训练目标与推理理论。',
    lab: '实验室、代码判分与对照实验。',
    engineering: '可复现训练与评测项目。',
  },
  curriculum_meta: {
    title: '从 Transformer 到大模型训练',
    subtitle: '以 MiniMind 为实践主线',
    estimated_weeks: 10,
    totals: {
      units: 10,
      completed_units: 1,
      lessons: 8,
      completed_lessons: 1,
      items: 18,
      completed_items: 2,
      stages: 6,
      modules: 18,
      resources: 27,
    },
    stage_count: 6,
  },
  lanes_meta: lanesMeta,
  framework_lane_meta: frameworkMeta,
  mastery_levels: masteryLevels,
  newbie_mode: ['先做诊断，跳过已掌握内容。', '默认只显示当前下一步。'],
}

const agent: LearningSpace = {
  ...llmCore,
  id: 'agent-engineering',
  name: 'Agent 工程',
  icon: 'bot',
  kind: 'domain',
  status: 'planned',
  order: 2,
  tagline: '从 Prompt 到 Harness：把模型变成可靠 Agent。',
  goal: '掌握 Agent 工程关键部件与权衡，并交付真实 Agent 功能。',
  estimated_weeks: 3,
  prerequisites: ['llm-core'],
  related_spaces: ['llm-core'],
  outcomes: ['能设计评测 Prompt/Context', '能实现带 Trace 的 Agent Loop'],
  lanes: {
    theory: {
      summary: 'Prompt/Context、RAG、MCP、A2A、Loop、Harness、Memory、RSI 与评测安全。',
      outcomes: ['能区分 Agent Loop、学习 Loop 与改进 Loop'],
    },
    lab: {
      summary: 'Prompt 版本、检索评测、最小 MCP Server、Loop Trace。',
      outcomes: ['能跑通并评测一个最小 RAG 流程'],
    },
    engineering: {
      summary: '平台内交付一个带权限、Trace、Eval 的 Agent 功能。',
      outcomes: ['能把知识工具通过 MCP 接入 AI 助手'],
    },
  },
  toolkit_refs: ['mcp-sdk', 'a2a-sdk'],
  frameworks: [mcp, a2a],
  framework_count: 2,
  progress: {
    curriculum_available: false,
    items: 0,
    completed_items: 0,
    percent: 0,
    units: 0,
    completed_units: 0,
    lessons: 0,
    completed_lessons: 0,
  },
  prerequisites_info: [
    {
      id: 'llm-core',
      name: 'LLM 核心',
      icon: 'core',
      kind: 'core',
      status: 'active',
      order: 1,
      tagline: '从 Transformer 直觉到预训练与对齐。',
    },
  ],
  related_info: [
    {
      id: 'llm-core',
      name: 'LLM 核心',
      icon: 'core',
      kind: 'core',
      status: 'active',
      order: 1,
      tagline: '从 Transformer 直觉到预训练与对齐。',
    },
  ],
  lane_summaries: {
    theory: 'Prompt/Context、RAG、MCP、A2A、Loop、Harness。',
    lab: 'Prompt 版本、检索评测、最小 MCP Server、Loop Trace。',
    engineering: '平台内交付一个带权限、Trace、Eval 的 Agent 功能。',
  },
  curriculum_meta: null,
}

const response: SpacesResponse = {
  version: 1,
  updated_at: '2026-12-24',
  total: 2,
  items: [llmCore, agent],
  lanes: lanesMeta,
  framework_lane: frameworkMeta,
  mastery_levels: masteryLevels,
  newbie_mode: llmCore.newbie_mode ?? [],
  frameworks_total: 32,
}

const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input)
  if (url.includes('/api/spaces/agent-engineering')) return json(agent)
  if (url.includes('/api/spaces/llm-core')) return json(llmCore)
  if (url.includes('/api/spaces')) return json(response)
  return json({})
})

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderWithClient(ui: ReactNode, path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('learning spaces UI', () => {
  it('lists spaces with lanes, progress, and toolkit summary', async () => {
    renderWithClient(<SpacesPage />, '/spaces')
    expect(await screen.findByRole('heading', { name: '学习空间地图' })).toBeInTheDocument()
    expect(screen.getByText('理论线')).toBeInTheDocument()
    expect(screen.getByText('工程实践线')).toBeInTheDocument()
    expect(screen.getByText('工具与框架辅线')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'LLM 核心' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agent 工程' })).toBeInTheDocument()
    expect(screen.getByText(/学习进度 2\/18/)).toBeInTheDocument()
    expect(screen.getByText('11%')).toBeInTheDocument()
    expect(screen.getByText('已上线')).toBeInTheDocument()
    expect(screen.getByText(/三主一辅结构已就绪/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Agent 工程/ }),
    ).toHaveAttribute('href', '/spaces/agent-engineering')
  })

  it('renders planned space detail with three lanes and F toolkit', async () => {
    renderWithClient(
      <Routes>
        <Route path="/spaces/:spaceId" element={<SpaceDetailPage />} />
      </Routes>,
      '/spaces/agent-engineering',
    )
    expect(await screen.findByRole('heading', { name: 'Agent 工程' })).toBeInTheDocument()
    expect(screen.getByText('规划中')).toBeInTheDocument()
    expect(screen.getByText('三条主线')).toBeInTheDocument()
    expect(
      screen.getByText(/Prompt\/Context、RAG、MCP、A2A、Loop、Harness、Memory、RSI/),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /工具与框架辅线/ })).toBeInTheDocument()
    expect(screen.getByText('MCP Python SDK')).toBeInTheDocument()
    expect(screen.getByText('A2A Protocol / SDK')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /先修：\s*LLM 核心/ })).toHaveAttribute(
      'href',
      '/spaces/llm-core',
    )
    expect(screen.getByText(/章节正在按「三主一辅」逐步落地/)).toBeInTheDocument()
  })

  it('renders active llm-core progress and entry to roadmap', async () => {
    renderWithClient(
      <Routes>
        <Route path="/spaces/:spaceId" element={<SpaceDetailPage />} />
      </Routes>,
      '/spaces/llm-core',
    )
    expect(await screen.findByRole('heading', { name: 'LLM 核心' })).toBeInTheDocument()
    expect(screen.getByText('学习路线已上线')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '进入学习路线 →' })).toHaveAttribute(
      'href',
      '/roadmap',
    )
    expect(screen.getByText(/2\/18 学习项已完成/)).toBeInTheDocument()
    expect(screen.getByText('认识')).toBeInTheDocument()
  })
})
