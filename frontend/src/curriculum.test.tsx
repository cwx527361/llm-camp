import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LessonPage } from './pages/LessonPage'
import { ResourcesPage } from './pages/ResourcesPage'
import { RoadmapPage } from './pages/RoadmapPage'
import type { CurriculumData, LessonDetail, UnitSummary } from './types'

const progress = (
  totalUnits = 1,
  doneUnits = 0,
  totalLessons = 0,
  doneLessons = 0,
) => {
  const totalItems = totalUnits + totalLessons
  const doneItems = doneUnits + doneLessons
  return {
    total_units: totalUnits,
    completed_units: doneUnits,
    total_lessons: totalLessons,
    completed_lessons: doneLessons,
    total_items: totalItems,
    completed_items: doneItems,
    percent: totalItems ? Math.round((doneItems / totalItems) * 100) : 0,
    state:
      doneItems === totalItems && totalItems > 0
        ? 'done'
        : doneItems > 0
          ? 'in_progress'
          : 'not_started',
  }
}

const baseUnit: UnitSummary = {
  id: 'token-01-tokenizer',
  slug: 'token-01-tokenizer',
  track: 'tool',
  stage: 1,
  order: 1,
  title: 'Tokenizer：文本怎样变成 token',
  summary: '从字符到 BPE 子词',
  est_minutes: 35,
  difficulty: 2,
  exam_relevance: 4,
  tags: ['tokenizer'],
  prerequisites: [],
  objectives: [],
  progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
  state: 'available',
}

const lockedUnit: UnitSummary = {
  ...baseUnit,
  id: 'norm-01-rmsnorm',
  slug: 'norm-01-rmsnorm',
  track: 'principle',
  stage: 1,
  order: 2,
  title: 'RMSNorm：为什么可以去掉均值',
  summary: '从 LayerNorm 到 RMSNorm',
  state: 'locked',
  progress: { status: 'not_started', completed_at: null, confidence: null, note_md: '' },
}

const resourceA = {
  id: 'tokenizers-docs',
  title: 'Hugging Face Tokenizers 文档',
  url: 'https://huggingface.co/docs/tokenizers/index',
  kind: '文档',
  language: 'en',
  license: 'Apache-2.0',
  why: '理解 BPE 与词表训练。',
  tags: ['tokenizer', 'bpe'],
  stages: [{ id: 'foundation', title: 'Transformer 基础' }],
  modules: [
    {
      id: 'm02-tokenizer',
      title: 'Tokenizer：从文本到 token ID',
      learning_mode: 'deep-unit',
      href: '/units/token-01-tokenizer',
    },
  ],
}

const resourceB = {
  id: 'minimind-repo',
  title: 'MiniMind 主仓',
  url: 'https://github.com/jingyaogong/minimind',
  kind: '代码',
  language: 'zh-CN',
  license: 'Apache-2.0',
  why: '从零训练小 LLM 的实践主线。',
  tags: ['minimind', 'pretrain'],
  stages: [{ id: 'foundation', title: 'Transformer 基础' }],
  modules: [
    {
      id: 'm02-tokenizer',
      title: 'Tokenizer：从文本到 token ID',
      learning_mode: 'deep-unit',
      href: '/units/token-01-tokenizer',
    },
    {
      id: 'm01-pytorch-basics',
      title: 'PyTorch 最小训练循环',
      learning_mode: 'lesson',
      href: '/lessons/m01-pytorch-basics',
    },
  ],
}

const curriculumData: CurriculumData = {
  version: 1,
  updated_at: '2026-12-23',
  title: '从 Transformer 到大模型训练',
  subtitle: '以 MiniMind 为实践主线。',
  estimated_weeks: 10,
  how_to_use: ['先读最小代码，再对照 MiniMind 源码做实践。'],
  stages: [
    {
      id: 'foundation',
      order: 1,
      icon: 'blocks',
      title: '基础与 Transformer 直觉',
      short_title: 'Transformer 基础',
      goal: '建立张量、分词与注意力直觉。',
      outcomes: ['能写最小 PyTorch 训练循环', '能解释 tokenizer 与注意力'],
      est_weeks: 2,
      progress: progress(1, 0, 1, 0),
      modules: [
        {
          id: 'm02-tokenizer',
          kind: 'core',
          title: 'Tokenizer：从文本到 token ID',
          summary: 'BPE、特殊 token 与压缩率。',
          est_minutes: 60,
          unit_ids: ['token-01-tokenizer'],
          resource_ids: ['tokenizers-docs', 'minimind-repo'],
          outcomes: ['能解释 BPE 合并规则'],
          practice: {
            title: '跑通 MiniMind 分词与解码',
            source: 'MiniMind tokenizer 脚本',
            steps: ['编码再解码一句话'],
            acceptance: '能解释压缩率与词表大小',
          },
          units: [baseUnit],
          resources: [resourceA, resourceB],
          lesson: null,
          progress: progress(1, 0),
          learning_mode: 'deep-unit',
        },
        {
          id: 'm01-pytorch-basics',
          kind: 'practice',
          title: 'PyTorch 最小训练循环',
          summary: '手写 forward/loss/backward。',
          est_minutes: 90,
          unit_ids: [],
          resource_ids: ['minimind-repo'],
          outcomes: ['能写出最小训练循环'],
          practice: {
            title: '训练一个线性回归',
            source: 'PyTorch 官方教程',
            steps: ['拟合 y=2x+1'],
            acceptance: '30 秒内 loss 下降',
          },
          units: [],
          resources: [resourceB],
          lesson: {
            id: 'm01-pytorch-basics',
            module_id: 'm01-pytorch-basics',
            title: 'PyTorch 最小训练循环：从张量到 optimizer.step',
            summary: '不依赖高层 Trainer 的最小训练闭环。',
            est_minutes: 25,
            objectives: ['能独立写出训练循环'],
            source_ids: ['minimind-repo'],
            version: 1,
            progress: { status: 'not_started', completed_at: null, updated_at: null },
          },
          progress: progress(0, 0, 1, 0),
          learning_mode: 'lesson',
        },
      ],
    },
    {
      id: 'modern-llm',
      order: 2,
      icon: 'cpu',
      title: '现代 LLM 架构组件',
      short_title: '现代架构',
      goal: '理解归一化、位置编码与 GQA。',
      outcomes: ['能对比 RMSNorm 与 LayerNorm'],
      est_weeks: 2,
      progress: progress(1, 0),
      modules: [
        {
          id: 'm05-rmsnorm',
          kind: 'core',
          title: 'LayerNorm → RMSNorm',
          summary: '归一化与 Pre-LN。',
          est_minutes: 70,
          unit_ids: ['norm-01-rmsnorm'],
          resource_ids: ['minimind-repo'],
          outcomes: ['能默写 RMSNorm 公式'],
          practice: {
            title: 'RMSNorm 实验与源码对照',
            source: 'RMSNorm 论文',
            steps: ['运行对照实验'],
            acceptance: '通过 code-rmsnorm',
          },
          units: [lockedUnit],
          resources: [resourceB],
          lesson: null,
          progress: progress(1, 0),
          learning_mode: 'deep-unit',
        },
      ],
    },
  ],
  resources: [resourceA, resourceB],
  plans: [
    {
      id: '10-week',
      title: '10 周系统路线',
      description: '默认 10 周节奏。',
      weeks: [
        {
          week: 1,
          stage_id: 'foundation',
          title: 'PyTorch + Tokenizer + Softmax',
          focus: '跑通训练循环和分词。',
          unit_ids: ['token-01-tokenizer'],
          resource_ids: ['pytorch-tutorials'],
          lesson_ids: ['m01-pytorch-basics'],
          practice: '完成 toy 训练循环。',
          checkpoint: '能解释 BPE 压缩率。',
          stage: {
            id: 'foundation',
            title: '基础与 Transformer 直觉',
            short_title: 'Transformer 基础',
            icon: 'blocks',
            order: 1,
          },
          units: [baseUnit],
          lessons: [
            {
              id: 'm01-pytorch-basics',
              module_id: 'm01-pytorch-basics',
              title: 'PyTorch 最小训练循环：从张量到 optimizer.step',
              summary: '不依赖高层 Trainer 的最小训练闭环。',
              est_minutes: 25,
              progress: { status: 'not_started', completed_at: null, updated_at: null },
            },
          ],
          resources: [
            {
              id: 'pytorch-tutorials',
              title: 'PyTorch 官方教程',
              url: 'https://pytorch.org/tutorials/',
              kind: '文档',
              language: 'en',
              license: 'BSD-3-Clause',
              why: '掌握最小训练循环。',
              tags: ['pytorch'],
            },
          ],
        },
      ],
    },
    {
      id: '8-week',
      title: '8 周压缩路线',
      description: '合并部分周，保留预训练与 SFT 实践。',
      weeks: [],
    },
  ],
  default_plan: '10-week',
  totals: {
    units: 2,
    completed_units: 0,
    lessons: 1,
    completed_lessons: 0,
    items: 3,
    completed_items: 0,
    stages: 2,
    modules: 3,
    resources: 2,
  },
}

type MockResponse = { ok: boolean; json: () => Promise<unknown> }
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<MockResponse>

const defaultFetch: FetchLike = async () => ({
  ok: true,
  json: async () => curriculumData,
})

const lessonDetail: LessonDetail = {
  id: 'm01-pytorch-basics',
  module_id: 'm01-pytorch-basics',
  title: 'PyTorch 最小训练循环：从张量到 optimizer.step',
  summary: '不依赖任何高层 Trainer 的最小训练闭环。',
  est_minutes: 25,
  objectives: ['能独立写出 forward → loss → backward → step 循环'],
  source_ids: ['minimind-repo'],
  version: 1,
  content_md:
    '## 本讲目标\n\n把训练循环跑通。\n\n## 动手示例\n\n```python\nprint("train step")\n```\n\n## 自测与参考答案\n\n答案。',
  progress: { status: 'not_started', completed_at: null, updated_at: null },
  stage: {
    id: 'foundation',
    title: '基础与 Transformer 直觉',
    short_title: 'Transformer 基础',
    icon: 'blocks',
    order: 1,
  },
  module: {
    id: 'm01-pytorch-basics',
    title: 'PyTorch 最小训练循环',
    kind: 'practice',
    summary: '手写 forward/loss/backward。',
    est_minutes: 90,
    outcomes: ['能写出最小训练循环'],
    practice: {
      title: '训练一个线性回归',
      source: 'PyTorch 官方教程',
      steps: ['拟合 y=2x+1'],
      acceptance: '30 秒内 loss 下降',
    },
  },
  resources: [resourceB],
  prev_lesson: null,
  next_lesson: { id: 'm08-block-swiglu', title: 'Transformer Block 与 SwiGLU' },
}

const fetchMock = vi.fn<FetchLike>(defaultFetch)

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(defaultFetch)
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

describe('redesigned curriculum pages', () => {
  it('renders stages, module practice, resource-only modules, and plans', async () => {
    renderWithClient(<RoadmapPage />, '/roadmap')
    expect(
      await screen.findByRole('heading', { name: '从 Transformer 到大模型训练' }),
    ).toBeInTheDocument()
    expect(screen.getByText('怎么用这条路线')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /1\. Transformer 基础/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '基础与 Transformer 直觉' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tokenizer：从文本到 token ID' })).toBeInTheDocument()
    expect(screen.getByText(/MiniMind 实践：跑通 MiniMind 分词与解码/)).toBeInTheDocument()
    expect(screen.getByText(/MiniMind 实践：训练一个线性回归/)).toBeInTheDocument()
    expect(screen.getAllByText('站内讲义').length).toBeGreaterThan(0)
    expect(
      screen.getAllByRole('link', { name: /PyTorch 最小训练循环：从张量到 optimizer\.step/ })[0],
    ).toHaveAttribute('href', '/lessons/m01-pytorch-basics')
    expect(
      screen.getAllByRole('link', { name: /Tokenizer：文本怎样变成 token/ })[0],
    ).toHaveAttribute('href', '/units/token-01-tokenizer')
    expect(screen.getByText('RMSNorm：为什么可以去掉均值').closest('a')).toBeNull()

    expect(screen.getByRole('button', { name: '10 周系统路线' })).toBeInTheDocument()
    expect(screen.getByText('PyTorch + Tokenizer + Softmax')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '8 周压缩路线' }))
    expect(screen.getByText(/合并部分周/)).toBeInTheDocument()
    expect(screen.queryByText('PyTorch + Tokenizer + Softmax')).not.toBeInTheDocument()
  })

  it('filters and links curated resources', async () => {
    renderWithClient(<ResourcesPage />, '/resources')
    expect(await screen.findByText('学习资源库')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Hugging Face Tokenizers 文档/ })).toHaveAttribute(
      'href',
      'https://huggingface.co/docs/tokenizers/index',
    )
    expect(screen.getByRole('link', { name: /MiniMind 主仓/ })).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /Tokenizer：从文本到 token ID/ }).length,
    ).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: '现代架构' }))
    expect(
      screen.queryByRole('link', { name: /Hugging Face Tokenizers 文档/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByText(/没有符合当前筛选条件的资源/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '全部阶段' }))
    fireEvent.change(screen.getByLabelText('搜索资源'), { target: { value: 'bpe' } })
    expect(
      screen.getByRole('link', { name: /Hugging Face Tokenizers 文档/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /MiniMind 主仓/ })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('搜索资源'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '代码' }))
    expect(screen.getByRole('link', { name: /MiniMind 主仓/ })).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Hugging Face Tokenizers 文档/ }),
    ).not.toBeInTheDocument()
  })

  it('renders an in-platform lesson and marks it complete', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/api/lessons/m01-pytorch-basics/complete') && method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            lesson_id: 'm01-pytorch-basics',
            progress: {
              status: 'done',
              completed_at: '2026-12-23T03:00:00+00:00',
              updated_at: '2026-12-23T03:00:00+00:00',
            },
          }),
        }
      }
      if (url.includes('/api/lessons/m01-pytorch-basics')) {
        return { ok: true, json: async () => lessonDetail }
      }
      return { ok: true, json: async () => curriculumData }
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/lessons/m01-pytorch-basics']}>
          <Routes>
            <Route path="/lessons/:lessonId" element={<LessonPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(
      await screen.findByRole('heading', {
        name: 'PyTorch 最小训练循环：从张量到 optimizer.step',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('读完你应该能')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '本讲目标' })).toBeInTheDocument()
    expect(screen.getByText(/站内讲义无需跳转外部网站/)).toBeInTheDocument()
    expect(screen.getByText(/MiniMind 实践与验收/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Transformer Block 与 SwiGLU/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '读完了，标记完成' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/lessons/m01-pytorch-basics/complete') &&
          init?.method === 'POST',
      )
      expect(call).toBeTruthy()
    })
  })
})
