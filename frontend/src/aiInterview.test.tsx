import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AiInterviewPage } from './pages/AiInterviewPage'
import { AiInterviewReportPage } from './pages/AiInterviewReportPage'
import { AiInterviewRoomPage } from './pages/AiInterviewRoomPage'
import type {
  AiInterviewPlan,
  AiInterviewReport,
  AiInterviewState,
  ResumeDetail,
  ResumeDiagnosis,
} from './types'

const diagnosis: ResumeDiagnosis = {
  overall_score: 82,
  summary: '项目与目标岗位匹配，但部分成果缺少评测口径。',
  sections: [
    { dimension: '岗位匹配', score: 86, comment: 'RAG 经验与 JD 相关。' },
    { dimension: '量化成果', score: 75, comment: '指标缺少评测口径。' },
  ],
  strengths: ['项目链路完整', '有业务指标'],
  risks: ['量化成果缺少评测方法'],
  missing_keywords: ['MCP 权限边界'],
  rewrite_suggestions: [
    {
      original: '将引用命中率提升到 88%',
      rewrite: '在 200 条固定评测集上将引用命中率提升到 88%',
      why: '补充口径方便验证。',
    },
  ],
  next_actions: ['补充 MCP 权限说明', '说明评测集规模'],
  model: 'qwen4-35b-a3b',
  target_company: '示例科技',
  target_role: 'Agent 工程师',
}

const resumeDetail: ResumeDetail = {
  id: 'r1',
  title: '测试简历',
  filename: 'resume.pdf',
  content_type: 'application/pdf',
  size_bytes: 2048,
  text_chars: 120,
  excerpt: '张三 · 高级后端工程师，负责 RAG 平台。',
  has_diagnosis: false,
  diagnosed_at: null,
  created_at: '2026-12-24T08:00:00+00:00',
  updated_at: '2026-12-24T08:00:00+00:00',
  text_md: '张三 · 高级后端工程师。负责企业知识库 RAG 平台，引用命中率 88%。',
  text_hash: 'abc123',
  diagnosis: null,
}

const plan: AiInterviewPlan = {
  id: 'plan1',
  resume_id: 'r1',
  company: '示例科技',
  role: 'Agent 工程师',
  jd: '负责 RAG、MCP 与 Agent 平台建设。',
  model: 'qwen4-35b-a3b',
  created_at: '2026-12-24T08:00:00+00:00',
  match_analysis: {
    summary: '候选人 RAG 经验与岗位匹配，需要验证 MCP 安全与系统设计。',
    strengths: ['RAG 检索链路', 'FastAPI 工程能力'],
    gaps: ['MCP 权限与审计', 'A2A 协作'],
    fit_score: 78,
    interview_strategy: '先深挖简历项目，再考察 MCP 与系统设计。',
  },
  search_results: {
    queries: [{ query: '示例科技 Agent 工程师 面试题 面经', results: [], error: null }],
    results: [
      {
        title: 'Agent 工程师面试面经',
        url: 'https://example.com/interview-notes',
        snippet: '常见问题：RAG 评测、MCP 权限、A2A 任务委派。',
      },
    ],
    errors: [],
  },
  questions: [
    {
      id: 'q1',
      category: 'resume_project',
      question: '请介绍你做的 RAG 项目，并说明检索链路的关键取舍。',
      why_ask: '验证简历项目真实性与技术深度。',
      reference_points: ['切块与召回', '引用与拒答', '离线评测口径'],
      follow_up_hint: '追问失败样例。',
      source_refs: ['resume'],
      difficulty: 4,
    },
    {
      id: 'q2',
      category: 'technical',
      question: 'MCP 中 tools、resources、prompts 的区别是什么？',
      why_ask: 'JD 要求 MCP 工具接入经验。',
      reference_points: ['tools 可执行', 'resources 提供上下文'],
      follow_up_hint: '追问权限。',
      source_refs: ['https://example.com/interview-notes', 'jd'],
      difficulty: 4,
    },
  ],
}

const initialRun: AiInterviewState = {
  id: 'run1',
  plan_id: 'plan1',
  resume_id: 'r1',
  company: '示例科技',
  role: 'Agent 工程师',
  status: 'in_progress',
  total_questions: 2,
  current_main_index: 0,
  pending_question: {
    kind: 'main',
    main_index: 0,
    prompt: plan.questions[0].question,
    category: 'resume_project',
    difficulty: 4,
  },
  turns_count: 0,
  last_evaluation: null,
  total_score: null,
  started_at: '2026-12-24T08:00:00+00:00',
  completed_at: null,
  created_at: '2026-12-24T08:00:00+00:00',
}

const report: AiInterviewReport = {
  id: 'run-report',
  plan_id: 'plan1',
  company: '示例科技',
  role: 'Agent 工程师',
  status: 'completed',
  total_score: 81.5,
  total_questions: 2,
  answered_count: 2,
  summary: '整体表现稳定，回答有结构且能落到具体经历。',
  dimensions: [
    { dimension: '准确性', score: 84, items_count: 2 },
    { dimension: '结构', score: 79, items_count: 2 },
  ],
  strengths: ['结构清晰', '能说明检索流程'],
  improvements: ['缺少量化指标与失败样例'],
  started_at: '2026-12-24T08:00:00+00:00',
  completed_at: '2026-12-24T08:15:00+00:00',
  turns: [
    {
      index: 0,
      main_index: 0,
      kind: 'main',
      prompt: '请介绍你做的 RAG 项目，并说明检索链路的关键取舍。',
      main_prompt: '请介绍你做的 RAG 项目，并说明检索链路的关键取舍。',
      category: 'resume_project',
      answer: '我用 Python/FastAPI 实现了检索链路。',
      evaluation: {
        score: 73,
        dimensions: { 准确性: 75, 结构: 72, 深度: 70, 表达: 76 },
        strengths: ['结构清晰'],
        improvements: ['缺少量化指标'],
        follow_up_question: '如何评估检索质量？',
        next_advice: '补充评测指标。',
      },
      answered_at: '2026-12-24T08:05:00+00:00',
    },
  ],
}

function json(data: unknown) {
  return { ok: true, json: async () => data }
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), 'http://localhost')
  const method = init?.method ?? 'GET'
  if (url.pathname === '/api/resumes' && method === 'GET') {
    return json({
      items: [
        {
          ...resumeDetail,
          text_md: undefined,
          text_hash: undefined,
          diagnosis: undefined,
        },
      ],
      total: 1,
    })
  }
  if (url.pathname === '/api/resumes/r1' && method === 'GET') return json(resumeDetail)
  if (url.pathname === '/api/resumes/r1/diagnose' && method === 'POST') {
    return json({
      resume: { ...resumeDetail, diagnosis, has_diagnosis: true, diagnosed_at: '2026-12-24T08:02:00+00:00' },
      model: 'qwen4-35b-a3b',
      diagnosed_at: '2026-12-24T08:02:00+00:00',
    })
  }
  if (url.pathname === '/api/ai-interviews/plan' && method === 'POST') return json(plan)
  if (url.pathname === '/api/ai-interviews' && method === 'POST') return json(initialRun)
  if (url.pathname === '/api/ai-interviews/run1' && method === 'GET') return json(initialRun)
  if (url.pathname === '/api/ai-interviews/run1/answers' && method === 'POST') {
    const body = JSON.parse(String(init?.body ?? '{}')) as { answer: string }
    if (body.answer.includes('追问回答')) {
      return json({
        ...initialRun,
        status: 'completed',
        pending_question: null,
        turns_count: 2,
        total_score: 86,
        completed_at: '2026-12-24T08:15:00+00:00',
        last_evaluation: {
          score: 90,
          dimensions: { 准确性: 90, 结构: 90, 深度: 88, 表达: 92 },
          strengths: ['能说明评测指标'],
          improvements: ['可以更具体'],
          follow_up_question: '',
          next_advice: '继续下一题。',
        },
      })
    }
    return json({
      ...initialRun,
      pending_question: {
        kind: 'follow_up',
        main_index: 0,
        prompt: '你能具体说明如何评估检索质量吗？',
        category: 'resume_project',
        difficulty: 4,
      },
      turns_count: 1,
      last_evaluation: {
        score: 72,
        dimensions: { 准确性: 72, 结构: 76, 深度: 68, 表达: 72 },
        strengths: ['结构清晰'],
        improvements: ['缺少量化指标'],
        follow_up_question: '你能具体说明如何评估检索质量吗？',
        next_advice: '下一轮把评测集说清楚。',
      },
    })
  }
  if (url.pathname === '/api/ai-interviews/run-report/report') return json(report)
  return json({ detail: 'not found' })
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function renderWithQuery(ui: ReactNode, initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AiInterviewPage', () => {
  it('diagnoses a resume, generates a plan with web results, and starts an AI interview', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview/ai" element={<AiInterviewPage />} />
        <Route path="/interview/ai/:sessionId" element={<div>AI ROOM PAGE</div>} />
      </Routes>,
      '/interview/ai',
    )
    expect(await screen.findByRole('heading', { name: 'AI 面试官：按你的简历和目标岗位出题' })).toBeInTheDocument()
    expect(await screen.findByText('测试简历')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('目标公司'), { target: { value: '示例科技' } })
    fireEvent.change(screen.getByLabelText('目标岗位'), { target: { value: 'Agent 工程师' } })
    fireEvent.change(screen.getByLabelText('岗位 JD'), {
      target: { value: '负责 RAG、MCP 与 Agent 平台建设。' },
    })

    fireEvent.click(screen.getByRole('button', { name: /诊断简历/ }))
    expect(await screen.findByText('简历诊断 · 测试简历')).toBeInTheDocument()
    expect(screen.getByText('项目与目标岗位匹配，但部分成果缺少评测口径。')).toBeInTheDocument()
    expect(screen.getByText('MCP 权限边界')).toBeInTheDocument()
    expect(screen.getByText(/在 200 条固定评测集上/)).toBeInTheDocument()
    const diagnoseCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes('/api/resumes/r1/diagnose') && init?.method === 'POST',
    )
    expect(JSON.parse(String(diagnoseCall?.[1]?.body))).toEqual({
      company: '示例科技',
      role: 'Agent 工程师',
      jd: '负责 RAG、MCP 与 Agent 平台建设。',
    })

    fireEvent.click(screen.getByRole('button', { name: /联网搜索并生成面试题/ }))
    expect(await screen.findByText(/Agent 工程师 · 面试题计划/)).toBeInTheDocument()
    expect(screen.getByText('请介绍你做的 RAG 项目，并说明检索链路的关键取舍。')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Agent 工程师面试面经/ })).toHaveAttribute(
      'href',
      'https://example.com/interview-notes',
    )
    expect(screen.getByText('78')).toBeInTheDocument()
    const planCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes('/api/ai-interviews/plan') && init?.method === 'POST',
    )
    expect(JSON.parse(String(planCall?.[1]?.body))).toMatchObject({
      resume_id: 'r1',
      company: '示例科技',
      role: 'Agent 工程师',
      question_count: 6,
      search_web: true,
    })

    fireEvent.click(screen.getByRole('button', { name: /开始 AI 面试/ }))
    expect(await screen.findByText('AI ROOM PAGE')).toBeInTheDocument()
    const startCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/api/ai-interviews') && init?.method === 'POST',
    )
    expect(JSON.parse(String(startCall?.[1]?.body))).toEqual({ plan_id: 'plan1' })
  })
})

describe('AiInterviewRoomPage', () => {
  it('shows AI evaluation and follow-up, then navigates to report when complete', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview/ai/:sessionId" element={<AiInterviewRoomPage />} />
        <Route path="/interview/ai/:sessionId/report" element={<div>AI REPORT PAGE</div>} />
      </Routes>,
      '/interview/ai/run1',
    )
    expect(await screen.findByText('请介绍你做的 RAG 项目，并说明检索链路的关键取舍。')).toBeInTheDocument()
    expect(screen.getByText(/主问题 1 \/ 2/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('我的回答'), {
      target: { value: '我用 FastAPI 实现了检索链路。' },
    })
    fireEvent.click(screen.getByRole('button', { name: /提交回答/ }))

    expect(await screen.findByText('AI 考官上一轮点评')).toBeInTheDocument()
    expect(screen.getAllByText('72').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/缺少量化指标/).length).toBeGreaterThan(0)
    expect(screen.getByText('你能具体说明如何评估检索质量吗？')).toBeInTheDocument()
    expect(screen.getByText('AI 考官追问')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('我的回答'), {
      target: { value: '追问回答：固定评测集并统计引用命中率。' },
    })
    fireEvent.click(screen.getByRole('button', { name: /提交回答/ }))
    expect(await screen.findByText('AI REPORT PAGE')).toBeInTheDocument()
  })
})

describe('AiInterviewReportPage', () => {
  it('renders AI score, dimensions, strengths, improvements, and turn review', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/interview/ai/:sessionId/report" element={<AiInterviewReportPage />} />
      </Routes>,
      '/interview/ai/run-report/report',
    )
    expect(
      await screen.findByRole('heading', { name: '示例科技 · Agent 工程师 · AI 面试复盘' }),
    ).toBeInTheDocument()
    expect(screen.getByText('82')).toBeInTheDocument()
    expect(screen.getByText('整体表现稳定，回答有结构且能落到具体经历。')).toBeInTheDocument()
    expect(screen.getAllByText(/结构清晰/).length).toBeGreaterThan(0)
    expect(screen.getByText(/缺少量化指标与失败样例/)).toBeInTheDocument()
    expect(screen.getByText('我用 Python/FastAPI 实现了检索链路。')).toBeInTheDocument()
    expect(screen.getByText('主问题 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /下载 Markdown 报告/ })).toHaveAttribute(
      'href',
      '/api/ai-interviews/run-report/report.md',
    )
  })
})
