import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'

const LANES = [
  {
    code: 'T',
    name: '理论线',
    question: '懂：Why / What',
    description: '原理、数学、协议、架构与取舍。先能解释为什么，再进入实践。',
    tone: 'border-sky-400/30 bg-sky-400/10',
    badge: 'bg-sky-400/20 text-sky-200',
  },
  {
    code: 'L',
    name: '实验落地线',
    question: '练：How / Verify',
    description: '最小可运行实验、代码判例与对照实验，把“看懂”变成“跑得通”。',
    tone: 'border-indigo-400/30 bg-indigo-400/10',
    badge: 'bg-indigo-400/20 text-indigo-200',
  },
  {
    code: 'E',
    name: '工程实践线',
    question: '做成品：Build / Ship / Run',
    description: '需求、设计、实现、测试、评测、文档与复盘，交付可验收的真实成果。',
    tone: 'border-emerald-400/30 bg-emerald-400/10',
    badge: 'bg-emerald-400/20 text-emerald-200',
  },
  {
    code: 'F',
    name: '工具与框架辅线',
    question: '会用 / 会选 / 会排错',
    description: '按章节需要出现的工具卡：API、坑、选型与替代方案，即用即学。',
    tone: 'border-fuchsia-400/30 bg-fuchsia-400/10',
    badge: 'bg-fuchsia-400/20 text-fuchsia-200',
  },
]

const FEATURES = [
  {
    icon: 'compass',
    tag: '学习路线',
    title: '从 Transformer 到大模型训练',
    description:
      '6 个阶段、18 个模块：注意力、现代架构、预训练、SFT/LoRA、DPO/GRPO、推理与评测，配合 MiniMind 源码实践。',
    href: '/roadmap',
    linkLabel: '查看完整路线 →',
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  },
  {
    icon: 'map',
    tag: '学习空间',
    title: '三主一辅的空间体系',
    description:
      'LLM 核心、Agent 工程、知识工程、数据工程、项目管理、架构……每个空间都用 T 理论 / L 实验 / E 工程 + F 工具框架组织。',
    href: '/spaces',
    linkLabel: '浏览学习空间 →',
    tone: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  },
  {
    icon: 'book',
    tag: '站内学习',
    title: '不跳外链也能学懂',
    description:
      '10 个深度单元 + 8 篇自包含站内讲义，核心讲解、公式、最小代码、常见误区、自测与答案都在平台内；外部资源只作延伸阅读。',
    href: '/roadmap',
    linkLabel: '进入学习路线 →',
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  {
    icon: 'network',
    tag: '个人知识库 Vault',
    title: '把知识沉淀成自己的',
    description:
      'Markdown + YAML 文件为真源，SQLite 做索引；原子笔记、标签、来源引用、[[双向链接]] 与反向链接，个人笔记默认只留在本机。',
    href: '/knowledge',
    linkLabel: '打开知识库 →',
    tone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  },
  {
    icon: 'chat',
    tag: 'AI 助教与陪学',
    title: '有引用的学习伙伴',
    description:
      '基于本地内容 RAG 的 AI 助教和单元内 AI 陪学：带着问题追问、定位到出处、分步提示，AI 草稿需经你确认。LM Studio 为可选本地模型。',
    href: '/tutor',
    linkLabel: '试试 AI 助教 →',
    tone: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
  },
  {
    icon: 'flask',
    tag: '练习 · 实验 · 复习',
    title: '闭环而不是一次性阅读',
    description:
      '交互可视化实验室、Python 代码判分、3 个 CPU 实验、FSRS 间隔复习、错题本与学习仪表盘，让每个知识点留下掌握证据。',
    href: '/labs',
    linkLabel: '探索实验室 →',
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
]

const SPACES = [
  {
    id: 'llm-core',
    icon: 'core',
    name: 'LLM 核心',
    desc: 'Transformer → 预训练 → 后训练 → 推理，10 单元 + 8 讲义',
    active: true,
  },
  {
    id: 'starter',
    icon: 'sprout',
    name: '0 起点桥接',
    desc: '环境、Python、Git、JSON/HTTP 与学习方法',
    active: false,
  },
  {
    id: 'agent-engineering',
    icon: 'bot',
    name: 'Agent 工程',
    desc: 'Prompt、RAG、MCP、A2A、Loop/Harness、受控 RSI',
    active: false,
  },
  {
    id: 'knowledge-engineering',
    icon: 'network',
    name: '知识工程',
    desc: '原子笔记、双向链接、经验卡、知识图谱与治理',
    active: false,
  },
  {
    id: 'data-engineering',
    icon: 'database',
    name: '数据工程',
    desc: '来源快照、数据管线、索引、质量/血缘与备份',
    active: false,
  },
  {
    id: 'project-management',
    icon: 'project',
    name: '项目管理',
    desc: '范围、里程碑、任务、风险、复盘与作品集',
    active: false,
  },
  {
    id: 'architecture',
    icon: 'layers',
    name: '架构',
    desc: '质量属性、模块边界、接口契约、演进与 ADR',
    active: false,
  },
]

const STATS = [
  { value: '7', label: '学习空间', hint: '三主一辅 · 持续扩展' },
  { value: '10 + 8', label: '深度单元 + 站内讲义', hint: '全部平台内学习' },
  { value: '31', label: '练习题', hint: '含单选 / 多选 / 判断 / 简答' },
  { value: '27', label: '精选资源', hint: '原始论文 · 文档 · 代码' },
  { value: '32', label: '工具框架卡', hint: '共享 F 辅线' },
]

export function HomePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-14 p-6 lg:p-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-100/80 px-6 py-10 sm:px-10 lg:px-12 lg:py-14 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-300/30 blur-3xl dark:bg-sky-700/20" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-violet-300/30 blur-3xl dark:bg-violet-800/20" />

        <div className="relative grid gap-10 lg:grid-cols-[1.12fr_0.88fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-sky-800 backdrop-blur dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              本地优先 · 个人学习空间 & 知识沉淀
            </div>

            <div className="mt-6">
              <img
                src="/logo-primary.svg"
                alt="LLM Camp"
                className="block h-14 w-auto dark:hidden lg:h-16"
              />
              <img
                src="/logo-dark.svg"
                alt="LLM Camp"
                className="hidden h-14 w-auto dark:block lg:h-16"
              />
            </div>

            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2.65rem]">
              把学习、实作与经验，
              <br />
              <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-sky-300 dark:via-indigo-300 dark:to-violet-300">
                沉淀成自己的知识系统
              </span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              从 Transformer 到大模型训练，再延伸到 Agent 工程、知识工程、数据工程与项目管理——
              用「三主一辅」学习空间把原理学懂、把实验跑通、把工程做出来，并把每一步沉淀进本地知识库。
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/spaces"
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                进入学习空间 →
              </Link>
              <Link
                to="/dashboard"
                className="rounded-xl border border-slate-300 bg-white/70 px-5 py-2.5 text-sm font-medium backdrop-blur transition hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900/60"
              >
                打开今日仪表盘
              </Link>
              <Link
                to="/knowledge"
                className="rounded-xl px-2 py-2.5 text-sm font-medium text-sky-700 underline decoration-sky-300 underline-offset-4 hover:text-sky-600 dark:text-sky-300"
              >
                探索知识库
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="check" size={14} className="text-emerald-500" />
                本地模型可选（LM Studio）
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="check" size={14} className="text-emerald-500" />
                数据留在本机 127.0.0.1
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="check" size={14} className="text-emerald-500" />
                内容与知识文件可版本化
              </span>
            </div>
          </div>

          {/* Today's loop mock */}
          <div className="relative mx-auto w-full max-w-sm">
            <div className="rounded-2xl border border-white/70 bg-white/80 p-5 shadow-xl shadow-sky-900/5 backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/70 dark:shadow-black/20">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-widest text-slate-400">
                  TODAY&apos;S LOOP
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  本地优先
                </span>
              </div>
              <div className="mt-3 text-base font-bold">今天，完成一个小闭环</div>
              <div className="mt-4 space-y-3">
                {[
                  ['T', '理论 · 学一点', '读一个站内讲义或深度单元，解释“为什么”。', 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'],
                  ['L', '实验 · 练一下', '跑通一个最小实验或代码判分，看到结果。', 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'],
                  ['E', '工程 · 做出来', '交付一个可验收的小成果，留下证据链。', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'],
                  ['K', '知识 · 留下来', '写一条原子笔记，用 [[链接]] 连到知识网络。', 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300'],
                ].map(([code, title, desc, tone]) => (
                  <div key={code} className="flex items-start gap-3">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${tone}`}
                    >
                      {code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{title}</div>
                      <div className="text-[11px] leading-relaxed text-slate-500">{desc}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 border-t border-slate-200/80 pt-3 text-[11px] text-slate-500 dark:border-slate-700/60">
                AI 可根据当前单元生成提示与口述追问，但每一步由你完成、由你确认。
              </div>
            </div>
            <div className="absolute -right-3 -top-3 hidden rotate-3 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-md sm:block dark:border-sky-900 dark:bg-slate-900 dark:text-sky-300">
              三主一辅 · T / L / E / F
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {STATS.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {stat.value}
            </div>
            <div className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              {stat.label}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">{stat.hint}</div>
          </div>
        ))}
      </section>

      {/* What is this */}
      <section className="space-y-6">
        <div className="max-w-3xl">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-600 dark:text-sky-400">
            WHY LLM CAMP
          </div>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            不是又一个课程列表，而是能持续使用的个人学习系统
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            LLM Camp 把「学什么、怎么练、做出什么、留下来什么」放在同一个本地工作台里：
            用清晰的学习路线建立模型直觉，用实验和工程交付检验理解，用知识库、错题与间隔复习把一次学习变成长期能力。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Link
              key={feature.title}
              to={feature.href}
              className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg ${feature.tone}`}
                >
                  <Icon name={feature.icon} size={20} />
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {feature.tag}
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold">{feature.title}</h3>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {feature.description}
              </p>
              <span className="mt-3 text-xs font-medium text-sky-600 group-hover:underline dark:text-sky-400">
                {feature.linkLabel}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Three lanes + F */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-slate-100 sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-300">
            LEARNING MODEL
          </div>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            三主一辅：知道为什么，也做得出结果
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
            每个学习空间都共享同一条学习内核，不靠“看完视频”自我安慰：
            理论线懂原理，实验落地线做最小验证，工程实践线交付真实成果；工具与框架辅线围绕主线按需出现。
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LANES.map((lane) => (
              <div key={lane.code} className={`rounded-2xl border p-4 ${lane.tone}`}>
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-extrabold ${lane.badge}`}
                  >
                    {lane.code}
                  </span>
                  <span className="text-[10px] text-slate-400">掌握有证据</span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">{lane.name}</h3>
                <div className="mt-0.5 text-[11px] text-slate-400">{lane.question}</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{lane.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
              认识 → 理解 → 会做 → 会交付 → 会迁移 / 会教
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
              完成标准：测验 / 实验可复现 / 交付可验收 / 复盘有证据
            </span>
          </div>
        </div>
      </section>

      {/* Spaces preview */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
              LEARNING SPACES
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
              从 LLM 核心出发，逐步扩展成个人知识 OS
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              每个空间都有独立的定位、先修关系、章节与作品产出，同时共享工具框架卡、知识库与项目沉淀。
            </p>
          </div>
          <Link
            to="/spaces"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:border-violet-400 dark:border-slate-700"
          >
            查看全部学习空间 →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SPACES.map((space) => (
            <Link
              key={space.id}
              to={`/spaces/${space.id}`}
              className={`group rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-sm ${
                space.active
                  ? 'border-sky-300 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/20'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sky-600 dark:text-sky-300">
                  <Icon name={space.icon} size={26} />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    space.active
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {space.active ? '已上线' : '规划中'}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-semibold">{space.name}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{space.desc}</p>
              <div className="mt-2 text-[11px] font-medium text-sky-600 group-hover:underline dark:text-sky-400">
                进入空间 →
              </div>
            </Link>
          ))}
        </div>
        <p className="text-xs text-slate-400">
          当前进度：LLM 核心、知识库 Vault、实验室、AI 助教与陪学、FSRS 复习与错题本已上线；
          其他学习空间与 Starter 桥接正在持续建设中。
        </p>
      </section>

      {/* Journey / CTA */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
              START SMALL, STAY CONSISTENT
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">从一条笔记、一个单元开始</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/roadmap"
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
            >
              从学习路线开始 →
            </Link>
            <Link
              to="/knowledge"
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:border-fuchsia-400 dark:border-slate-700"
            >
              写下第一条知识笔记
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['01', '选一个空间', '浏览学习空间，按基础与目标选择起点。'],
            ['02', '学一点 + 练一下', '读理论、跑实验，用测验确认理解。'],
            ['03', '交付一个小成果', '在工程实践线中完成可验收的作品。'],
            ['04', '沉淀与复盘', '知识库、错题、间隔复习与经验卡长期留存。'],
          ].map(([num, title, desc]) => (
            <div key={num} className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/50">
              <div className="text-xs font-bold tracking-widest text-sky-500">{num}</div>
              <div className="mt-1 text-sm font-semibold">{title}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
