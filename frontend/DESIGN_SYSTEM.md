# LLM Camp 前端设计规范

> Version **1.0.0** · 生效日期 2026-12-25 · 适用 `frontend/src/**` 的所有页面、组件与样式
>
> 本文件是前端界面风格的唯一规范来源。**后续任何前端页面、组件、改版或主题相关改动，必须先阅读并遵循本规范。**
> 与规范冲突的旧实现不应被复制为新代码的样板。规范变更必须同步更新本文件与 `specs/028-frontend-design-system/`。

---

## 1. 设计原则

LLM Camp 是本地优先的个人学习工作台，界面风格必须传达 **安静、清晰、可信、可长期使用**。

1. **Clean first（干净优先）**：先保证信息层级与留白，再考虑装饰。不允许为了“丰富”堆叠渐变、光晕、标签与数据块。
2. **Calm sky–violet（克制的天蓝—紫主题）**：主色为 sky，辅助色为 violet / indigo；暖色（amber / rose）只用于提示、强调或章节差异。
3. **One visual language（全站一套语言）**：页面标题、Hero、卡片、图标、按钮、输入框、空态、深色模式在所有模块保持同一套规则。
4. **Content before chrome（内容优先）**：20% 的视觉强调只留给页面标题、当前选中项与主操作；其余元素保持低对比度。
5. **Local-first & accessible（本地优先且可访问）**：不依赖外部字体与图片；键盘可用、语义化标签完整、浅/深色均可读。

### 1.1 禁止事项

- 禁止引入新的字体族、外部字体 CDN、图标字体或 emoji 图标；统一使用 `components/Icon.tsx`。
- 禁止在页面/组件里随意使用未列入本规范的颜色值（数据可视化常量 `graphMeta.ts` 等除外）。
- 禁止给同一页面叠加多个大面积渐变 Hero。
- 禁止使用高饱和纯色大面积背景、霓虹发光、玻璃拟态、重阴影来“提升设计感”。
- 禁止修改 `brand/` 与 `frontend/public/` 中的官方 Logo 图形与配色；字标文字应按品牌规范呈现。

---

## 2. 品牌与主题识别

### 2.1 品牌资产

品牌规范以 [`brand/README.md`](../brand/README.md) 为准：

- `logo-mark.svg`：深空蓝圆角徽章 + 三色学习主线（理论青 / 实验紫 / 实践绿）+ 星光；保留原图形与配色。
- 侧栏品牌字标：`LLM Camp`。其中 `LLM` 使用主文字色，`Camp` 使用 `from-sky-600 to-violet-600` 渐变（深色 `from-sky-300 to-violet-300`）。
- 不在 Logo 上叠加额外发光或旋转；仅允许细描边（`ring-1 ring-slate-900/5 dark:ring-white/10`）。
- 必须保留可访问名称：侧栏品牌链接 `aria-label="LLM Camp 首页"`；视觉字标可拆成装饰节点，但页面测试仍应能检索到 `LLM Camp` 文本。

### 2.2 主题气质

- **主基调**：近白底 + slate 中性色 + 低饱和 sky/violet 渐变。
- **强调色出现位置**：Hero 渐变、激活态、主按钮、图标底座、进度条、数据图形、少量 tinted 卡片。
- **页面留白**：卡片内 `p-5`，卡片间距 `gap-4`，区块间距 `space-y-4` 或 `space-y-5`，页面底部保留 `p-6 lg:p-8`。
- **信息密度**：工作台型页面（AI 助教、知识库）可更紧凑；内容消费型页面（首页、模拟面试、仪表盘）使用 Hero + 卡片分层。

---

## 3. 色彩系统

统一使用 Tailwind 默认调色板中的 **slate / sky / violet / indigo / emerald / amber / red / rose**；不得引入新的色相体系。

### 3.1 中性表面与文字

| 角色 | 浅色模式 | 深色模式 | 说明 |
|---|---|---|---|
| 页面背景 | `bg-white` | `dark:bg-slate-950` | App 主内容底色 |
| 标准卡片 | `bg-white` | `dark:bg-slate-900` | 主要内容容器 |
| 柔和内嵌面 | `bg-slate-50/80` | `dark:bg-slate-950/40` | 指标小卡、内嵌面板 |
| 次级内嵌面 | `bg-slate-100` / `bg-slate-50/70` | `dark:bg-slate-800` / `dark:bg-slate-900/60` | 图标底座、图表轨道 |
| 标准描边 | `border-slate-200` | `dark:border-slate-800` | 卡片、分隔线 |
| 细分隔线 | `border-slate-100` | `dark:border-slate-800` | 卡片内部 header/body 分界 |
| 强描边 | `border-slate-300` | `dark:border-slate-700` | 输入框、次级按钮 |
| 主文字 | `text-slate-900` | `dark:text-slate-100` | 标题、关键数字 |
| 正文 | `text-slate-600` | `dark:text-slate-300` | 说明文字、正文 |
| 次级信息 | `text-slate-500` | `dark:text-slate-400` | 卡片副标题、辅助说明 |
| 弱信息 | `text-slate-400` | `dark:text-slate-500` | 时间、占位符、计数 |
| 悬浮背景 | `hover:bg-slate-50` / `hover:bg-white/80` | `dark:hover:bg-slate-800/60` | 列表、菜单项 |

### 3.2 品牌强调色

| 语义 | 色值（浅色） | Tailwind 用法 | 典型场景 |
|---|---|---|---|
| 主强调 Sky | `#0284c7`（sky-600） | `text-sky-600` / `bg-sky-600` / `border-sky-300` | 主操作、链接、图表、导航激活 |
| 深色主强调 | `#38bdf8`（sky-400） | `dark:text-sky-300/400` / `dark:bg-sky-500` | 深色模式可读的强调色 |
| 辅助 Violet | `#7c3aed`（violet-600） | `bg-violet-50` / `text-violet-600` / `border-violet-200` | 笔记、第二指标、第二主题色 |
| 辅助 Indigo | `#4f46e5`（indigo-600） | `from-sky-500 to-indigo-500` | 图标底座渐变、资源节点 |
| 柔光背景 | `bg-sky-50` / `bg-violet-50` / `bg-emerald-50` / `bg-amber-50` | 深色对应 `dark:bg-*-950/40` 或 `/30` | 状态标签、icon tile、tinted 任务卡 |

### 3.3 语义色

| 语义 | 文字/图标（浅色） | 背景（浅色） | 深色模式 |
|---|---|---|---|
| 成功 / 已连接 | `text-emerald-700` 或 `text-emerald-600` | `bg-emerald-50` | `dark:text-emerald-300` / `dark:bg-emerald-950/40` |
| 提示 / 连续学习 | `text-amber-700` / `text-amber-800` | `bg-amber-50` | `dark:text-amber-200/300` / `dark:bg-amber-950/40` |
| 错误 / 警告 | `text-red-600` 或 `text-rose-700` | `bg-red-50` / `bg-rose-50` | `dark:text-red-300` / `dark:bg-red-950/30` 或 rose |
| 信息 | `text-sky-700` | `bg-sky-50` | `dark:text-sky-300` / `dark:bg-sky-950/30` |
| 中性标签 | `text-slate-500` | `bg-slate-100` / `bg-slate-50` | `dark:text-slate-400` / `dark:bg-slate-800` |

**透明度约定**：浅色柔和填充通常 `50/60/70/80`；深色柔和填充使用 `*-950/20`～`*-950/50`。边框与背景同色相，透明度 `/60`～`/80`。

### 3.4 Hero 渐变

旗舰/顶层页面统一使用以下渐变之一，并在同一模块内保持稳定：

```text
浅色：bg-gradient-to-br from-sky-50 via-white to-violet-100/80
深色：dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40
```

- 紧凑 Hero 可使用 `to-violet-50/80`（仍在 sky→white→violet 色域内）。
- 章节差异可用 `from-amber-50 via-white to-sky-50` 或 `from-violet-50 via-white to-sky-50`（参考模拟面试、面试官工作室）。
- Hero 内光晕只使用同色系低透明度模糊圆：
  `bg-sky-300/30 blur-3xl dark:bg-sky-700/20`、`bg-violet-300/30 dark:bg-violet-800/20`，最多 2 个。
- 禁止在 Hero 外大面积使用强渐变背景。

### 3.5 数据可视化色板

- **知识图谱节点类型**（`components/knowledge/graphMeta.ts` 为唯一来源）：
  - 个人笔记 `#7c3aed` · 深度单元 `#0284c7` · 站内讲义 `#0891b2` · 练习题 `#059669`
  - 前沿条目 `#d97706` · 学习资源 `#4f46e5` · 知识标签 `#64748b` · 待创建 `#94a3b8`
- **趋势/统计图**：主数据使用 `sky-500`，第二系列 `violet-500`，正向指标 `emerald-500`，强调/提示 `amber-500`，错误 `red-600`。
- 图形背景保持透明或 `slate-50` 级；弱数据柱使用 `bg-slate-100 dark:bg-slate-800`；当前项高亮使用 `from-violet-500 to-sky-400`。
- 数据图形必须提供等价文本/tooltip/表格信息，不能只依赖颜色。

---

## 4. 字体与排版

### 4.1 字体族

```css
font-family: ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif;
font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
```

- 中文优先（`zh-CN`），不引入 Web Font。
- 数字使用 `tabular-nums`（统计值、进度、表格、图表标签）。

### 4.2 字号阶梯

| 角色 | 类名 | 说明 |
|---|---|---|
| 旗舰 Hero 标题 | `text-3xl font-extrabold tracking-tight sm:text-4xl` | 首页、模拟面试、面试官工作室、仪表盘 |
| 紧凑 Hero / 工作台 Hero 标题 | `text-3xl font-bold tracking-tight` | 知识库、AI 助教页头；同一页面不可混用两种 Hero 密度 |
| 区块标题 | `text-xl font-bold tracking-tight` | 如「多维度学习洞察」 |
| 卡片标题 | `text-base font-semibold` 或 `text-lg font-semibold` | 统一用 `text-base` 为默认；信息型大卡片可用 `text-lg` |
| 关键数字 | `text-2xl` / `text-3xl` + `font-extrabold` / `font-bold` + `tabular-nums` | 指标卡、统计值 |
| 正文 | `text-sm leading-relaxed` | 描述、列表、表单内容 |
| 次级正文 | `text-[13px]` / `text-xs` | 仅在确实需要密度的侧栏/子导航使用 `text-[13px]` |
| 标签/辅助 | `text-xs text-slate-500 dark:text-slate-400` | 副标题、hint、计数 |
| 极小元信息 | `text-[11px]` / `text-[10px]` | 仅用于徽标、时间戳、图表坐标、overline；正文禁止小于 `text-xs` |
| 等宽 | `font-mono text-xs` 或 `text-sm` | 代码、JSON、参数、编辑区 |

### 4.3 Overline / 眉题

Hero 顶部统一使用胶囊眉题：

```html
<div class="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-sky-800 backdrop-blur dark:border-sky-900 dark:bg-slate-900/60 dark:text-sky-200">
  <Icon name="dashboard" size={14} />
  TODAY'S LEARNING DASHBOARD
</div>
```

- 使用小号全大写英文 + 中文标题；一处页面只保留一个主眉题。
- 眉题颜色默认 sky；知识库等主题模块允许 violet / sky 组合，但不得使用高饱和实心胶囊。

### 4.4 文案

- 中文为主；英文只用于类别眉题、代码标识、产品名。
- 标题简洁直述；副标题一行说清“这个页面/卡片能做什么”，不使用营销式夸张。
- AI 生成内容必须显示 `AI 生成 · 请核对` 或等效提示，且提供原文/引用核对入口。
- 空状态、错误状态必须给出下一步可执行动作。

---

## 5. 布局、间距与响应式

### 5.1 App Shell

- 左侧导航：固定宽 `w-60`（240px），`sticky top-0 h-screen overflow-y-auto p-4`。
- 顶栏：`h-14`（56px），磨砂背景 `bg-white/80 backdrop-blur-xl dark:bg-slate-950/80`，底边细分隔线。
- 主内容：`min-w-0 flex-1`；页面自身负责 `max-w-7xl mx-auto`。
- 左侧栏在有横向滚动风险时必须收缩/横向滚动内容，不得产生页面级水平滚动条。

### 5.2 页面容器与节奏

| 场景 | 规范 |
|---|---|
| 标准页面 | `mx-auto max-w-7xl space-y-4 p-6 lg:p-8`；内容较多的页面可用 `space-y-5` |
| 模块间距 | 大区块之间 `space-y-4` 或 `gap-4`；同一张卡片内部字段之间 `space-y-3` |
| 卡片内边距 | 常规 `p-5`；紧凑卡 `p-4`；Hero `px-6 py-6 sm:px-8 lg:px-10`（紧凑）或 `px-6 py-7 sm:px-8 lg:px-10` |
| 栅格 | 两栏 `grid gap-4 lg:grid-cols-2`；三栏指标 `sm:grid-cols-3`；主次分栏常用 `lg:grid-cols-[1.05fr_0.95fr]` |
| 页面宽度 | 不允许页面内容超过 `max-w-7xl` 后继续全宽铺满（工作台内部面板除外） |

### 5.3 断点

使用 Tailwind 默认断点：`sm 640px`、`md 768px`、`lg 1024px`、`xl 1280px`。

- 桌面优先保证 1280px+ 完整视图。
- 1024px 左右：多栏逐步收为两栏或堆叠，禁止文字溢出。
- 760px 窄视口（全局侧栏仍占 240px）下页面必须可滚动、无水平溢出；工作台多栏切换为纵向堆叠。
- 所有 `grid` 子项需 `min-w-0` 或 `minmax(0,1fr)`，长标题使用 `truncate` / `line-clamp-2`。

---

## 6. 圆角、描边、阴影与层级

| 元素 | 圆角 | 默认视觉 |
|---|---|---|
| 页面 Hero / 大型外层容器 | `rounded-3xl` | `border border-slate-200 bg-gradient-to-br ... dark:border-slate-800` |
| 标准卡片 / 面板 | `rounded-2xl` | `border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900` |
| 紧凑卡片 / 嵌套面板 | `rounded-xl` | `border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40` |
| 图标底座 | `rounded-xl`（36px）/ `rounded-lg`（24px） | 柔和色底 + 同色系图标 |
| 输入框 / 按钮 | `rounded-lg` 或 `rounded-xl` | 按钮与输入框必须成套统一（Hero CTA 用 `rounded-xl`，行内表单用 `rounded-lg`） |
| 胶囊/标签 | `rounded-full` | 状态、标签、segmented 外层 |
| 小型标签 | `rounded-md` / `rounded-lg` | 计数、快捷键、小按钮 |

- **阴影**：默认卡片不加阴影，用描边 + 背景层次区分；只允许 CTA、悬浮态、磨砂小卡、工作台浮层使用 `shadow-sm`（悬浮卡片 `hover:shadow-sm/md`）。不要用大范围投影。
- **悬浮卡片**：交互卡片 `rounded-2xl transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-sm`（深色 `dark:hover:border-sky-800`）；非交互卡片不加位移。
- **层级**：`sticky` header 使用 `z-10`；悬浮层/弹窗 `z-40/50`；图内工具条 `z-10`，不在页面随意使用 `z-[999]`。

---

## 7. 核心组件模式

### 7.1 页面 Hero

顶层/旗舰页面的默认结构：

```html
<section class="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50 via-white to-violet-100/80 px-6 py-7 sm:px-8 lg:px-10 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
  <div class="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl dark:bg-sky-700/20" />
  <div class="relative flex flex-wrap items-center justify-between gap-5">
    <div class="min-w-0 max-w-2xl">
      <div class="...眉题胶囊...">眉题</div>
      <h1 class="mt-2.5 text-3xl font-extrabold tracking-tight sm:text-4xl">页面标题</h1>
      <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">一句说明页面价值。</p>
    </div>
    <button class="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white ...">主操作</button>
  </div>
</section>
```

规则：

- Hero 只保留 **一个主 CTA**，且主 CTA 使用 `bg-slate-900 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-xl`。
- 信息摘要最多 3 个指标（如仪表盘），使用半透明小卡 `rounded-2xl border-white/70 bg-white/80 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/70`；不要在 Hero 再堆叠能力徽标列表与重复数据。
- 页面主内容较多时，Hero 下方使用 `space-y-4` 进入卡片区；Hero 不应抢走首屏全部高度。
- 工作台型页面（知识库、AI 助教）可使用紧凑 Hero 或省略 Hero，但仍遵循同一色系与字体层级。

### 7.2 标准卡片

```html
<section class="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
  <div class="flex items-start gap-3">
    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
      <Icon name="gauge" size={18} />
    </span>
    <div>
      <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">卡片标题</h2>
      <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">一句话说明。</p>
    </div>
  </div>
  ...
</section>
```

- 卡片标题默认 `text-base font-semibold`；副标题 `text-xs text-slate-500 dark:text-slate-400`。
- 图标底座同色系三档：`h-9 w-9 rounded-xl bg-{tone}-50 text-{tone}-600 dark:bg-{tone}-950/50 dark:text-{tone}-300`；主 CTA/品牌图标底座可用 `bg-gradient-to-br from-sky-500 to-indigo-500 text-white`。
- 卡片内分组优先使用留白与细分隔线（`border-t border-slate-100 pt-3 dark:border-slate-800`），不要嵌套多层同色实线卡片。
- 列表/任务行 hover 用 `hover:bg-slate-50 dark:hover:bg-slate-800/60`；选中态用 `bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300`。

### 7.3 Tinted 任务卡 / 强调卡

同一行最多 3～4 个不同色相的 tinted 卡片，且每个色相只表达一个语义：

```html
<Link class="group rounded-xl border border-sky-200/70 bg-sky-50/60 p-3.5 transition hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-50 hover:shadow-sm dark:border-sky-900/60 dark:bg-sky-950/20 ...">
```

允许色相：sky（第一/学习）、violet（第二/架构/工程）、amber（第三/练习/提示）、emerald（成功/通过）、rose（风险/失败）。正文一律使用 slate 文本，不使用彩色正文（语义色短标签/图标除外）。

### 7.4 按钮与链接

| 类型 | 类名规范 | 用途 |
|---|---|---|
| Hero / 主提交 | `rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white` | 页面主 CTA、新建、开始 |
| 行内主操作 | `rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50` | 表单提交、卡片内动作、发送 |
| 次级操作 | `rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300` | 返回、筛选、辅助动作 |
| 轻量图标按钮 | `flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800` | 放大、刷新、关闭 |
| 危险操作 | `rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-300` | 删除、丢弃 |
| 文字链接 | `text-sky-600 underline hover:text-sky-500 dark:text-sky-400`；导航式动作用 `Link` + 颜色 hover | Markdown、引用、跳转 |

- 主按钮不得在同一个视觉层级出现超过 1 个；多个操作时其余使用次级/幽灵样式。
- 所有按钮使用 `<button type="button|submit">`；必须有可访问名称（可见文字或 `aria-label`）。
- 禁用态统一 `disabled:opacity-50`（或 `disabled:opacity-40`）；不要仅靠颜色变化表达禁用。
- 图标 + 文本按钮的图标默认 `size={14~16}`，且 `aria-hidden`（Icon 组件默认）。

### 7.5 表单与筛选

- 表单字段：`space-y-3`；label `text-[11px] text-slate-500` 或 `text-xs font-medium text-slate-500`；输入框：

```text
w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5/2 text-xs/sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950
```

- 多行编辑/代码/JSON 使用 `font-mono text-sm leading-relaxed` + `resize-y`。
- 搜索框：左侧 `search` 图标 + `pl-8/9`，`rounded-lg border-slate-300 bg-white py-1.5/2 text-xs/sm dark:border-slate-700 dark:bg-slate-950`。
- 分段切换（时间窗口、筛选）：外层 `inline-flex rounded-lg/rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900`，选中项 `bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100`；使用 `aria-pressed`。
- 类型筛选胶囊：`rounded-full border px-3 py-1.5 text-xs`；启用项 `border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800`，禁用项 `border-dashed border-slate-200 text-slate-400 opacity-60`，必须有 `aria-pressed`。
- 标签输入/展示：`rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300`。
- 校验错误使用 `role="alert"` + 红色柔和提示条；成功使用 `role="status"` + emerald 柔和提示条。

### 7.6 指标卡与进度条

- KPI：标签 `text-xs font-medium text-slate-500 dark:text-slate-400`；数值 `text-2xl/3xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-slate-100`；提示 `text-xs text-slate-500 dark:text-slate-400`；图标底座 32/36px。
- 进度条轨道：`h-1.5/h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800`；填充：主进度 `bg-sky-500` / 主流程 `bg-gradient-to-r from-sky-500 to-violet-500` / 成功 `bg-emerald-500`。
- 进度百分比必须用 `tabular-nums`，并保留文字表达（`25%`、`1/3 单元`），不要只靠进度条。

### 7.7 状态标签与提示条

- 胶囊标签：`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium` + 语义色（见 3.3）。
- 提示条：`rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50 to-violet-50/60 px-4 py-3 text-sm ...`；错误提示条为 `border-red-200 bg-red-50 text-red-700 dark:...`，必须 `role="alert"` 或 `role="status"`。
- 必填/状态圆点：`h-1.5 w-1.5 rounded-full` 或 `h-2 w-2`，颜色与语义一致；成功连接绿点 `bg-emerald-500`，离线用 `bg-slate-400`。

### 7.8 空态 / 加载 / 错误

- 空态：虚线边框柔底 `rounded-xl/2xl border border-dashed border-slate-200 bg-slate-50/60 p-4/6 ... dark:border-slate-700 dark:bg-slate-950/30`；包含一句现状说明 + 一个下一步动作。
- 加载：轻量 skeleton 使用 `animate-pulse rounded bg-slate-100 dark:bg-slate-800`；不要全屏旋转转圈；按钮 loading 文案用「…中」并在完成后恢复。
- 错误：给出失败原因 + 重试动作；不得吞掉错误或只显示空白。
- 每个异步视图必须覆盖 loading / empty / error / success 四态。

### 7.9 AI 与对话组件

- AI 助教工作台使用独立作用域样式 `tutor.css`，但颜色/间距/圆角继续遵守本规范（slate 表面 + sky 主色，用户气泡 sky-600 白字，助手正文纯文本）。
- 思考过程（reasoning）：可折叠面板，默认展开保留滚动高度上限（`max-h-72 overflow-y-auto`），标题「思考过程」；完成态可收起。
- 工具调用：`rounded-xl border border-slate-200 bg-slate-50/70`，工具名与参数使用 `font-mono`，不伪造成功状态。
- 引用：`text-sky-600` 链接或柔和 pill；AI 生成内容一律附 `AI 生成 · 请核对` 提示。
- 流式/生成中：打字点 / 光标使用 sky 色，支持「停止生成」且禁用态清晰。

### 7.10 数据可视化与知识图谱

- 图表位于标准卡片内；标题/副标题沿用卡片 header（icon tile + title + subtitle）。
- 柱状图：轨道零值 `bg-slate-100 dark:bg-slate-800`；有效柱 `bg-sky-400/80 group-hover:bg-sky-500`；当前/强调柱 `bg-gradient-to-t from-violet-500 to-sky-400`；柱高映射需有最小可见高度（4px）与 tooltip/title 文本。
- 雷达图：描边 `stroke-sky-500`，填充 `fill-sky-500/25`，网格 `stroke-slate-200 dark:stroke-slate-800`。
- 知识图谱：节点色严格引用 `graphMeta.ts`；背景为浅色渐变/深色渐变，不使用点阵背景；标签仅在选中、悬停、搜索命中、邻居聚焦或放大后显示；类型筛选必须有 `aria-pressed`。
- 图表区域必须是相对定位容器，空数据时显示引导文案而不是空白坐标轴。

### 7.11 弹窗 / 浮层 / 工作台

- 弹窗：`rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900`；遮罩 `bg-slate-900/30`（深色 `/50`）；必须支持 Esc、遮罩关闭、焦点管理。
- 图内浮层：`rounded-xl border border-slate-200 bg-white/95 p-2 shadow-xl shadow-slate-900/10 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95`，右上角关闭按钮 `aria-label="关闭..."`。
- 三栏工作台（OpenWiki 风格）使用单一大圆角卡片 + 内部分隔线；中间图谱与右侧阅读器独立滚动；窄屏按 `1279px`、`900px` 两级折叠。
- 所有固定/吸顶区域必须有明确背景与底部分隔，避免内容穿透。

---

## 8. 导航与侧栏

- 侧栏背景：`bg-gradient-to-b from-white via-sky-50/40 to-violet-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-violet-950/20`，右边框 `border-slate-200/70 dark:border-slate-800/80`。
- 品牌区：`rounded-2xl hover:bg-white/70`，Logo 40px，字标 17px 加粗，副标题 10px `tracking-wide text-slate-400 dark:text-slate-500`。
- 一级导航项：`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition`。
  - 普通态：`text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100`
  - 激活态：`bg-gradient-to-r from-sky-50 via-white to-violet-50 text-slate-900 shadow-sm ring-1 ring-sky-200/70 dark:from-sky-950/40 dark:via-slate-900 dark:to-violet-950/40 dark:text-slate-100 dark:ring-sky-900/60`
  - 图标底座：激活 `bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-300`；未激活 `text-slate-400 group-hover:text-slate-600 dark:text-slate-500`。
- 分组标题：`px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400/90 dark:text-slate-500`。
- 分组折叠：`aria-expanded`；当前路由在组内自动展开；子导航激活态 `bg-sky-50/80 font-medium text-sky-700 dark:bg-sky-950/40 dark:text-sky-300`；左侧竖线 `border-slate-200/80 dark:border-slate-800`。
- 分隔线：`h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent dark:via-slate-800`。
- 主题切换按钮：`rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2 text-xs text-slate-500 shadow-sm backdrop-blur hover:border-sky-200 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-sky-900 dark:hover:text-sky-300`；图标 13px 置于 20px 小底座；必须保留 `aria-label="切到深色/切到浅色"`。
- 不得移除/重命名现有可访问名称：`主导航`、`学习与复习`、`面试与前沿`、`设置`、`切到深色/切到浅色`。

---

## 9. 深色模式

- 每个颜色类必须成对提供 `dark:`：背景/边框/文字/阴影/占位符都要检查；不允许深色模式出现纯白输入框或不可读的黑字。
- 主画布 `dark:bg-slate-950`；卡片 `dark:bg-slate-900`；嵌套柔底 `dark:bg-slate-950/40`；边框 `dark:border-slate-800`（输入框 `dark:border-slate-700`）。
- Hero 深色统一 `dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40`（或 violet 变体）；光晕降低透明度至 `/15`～`/20`。
- 语义色在深色模式使用 300/200 级文字色 + 950 级半透明底；不能用 600/700 深色文字放在深底上。
- 阴影在深色模式通常隐藏或降低（`dark:shadow-none` / `dark:shadow-black/20`），用描边表达层级。
- 侧栏/顶栏/工作台/图表需在深色模式单独截图验收。

---

## 10. 可访问性与交互

- 语义化：页面只能有一个 `<h1>`；卡片标题用 `<h2>`/`<h3>`；操作使用 `<button>`，导航使用 `<Link>`/`<NavLink>`。
- 所有图标按钮必须提供 `aria-label` 或可见文字；装饰图标保持 `aria-hidden`（Icon 默认）。
- 分段/切换类按钮使用 `aria-pressed`；折叠组使用 `aria-expanded`；当前导航由 `NavLink` 自动输出 `aria-current="page"`。
- 表单必须有关联 `<label>` 或 `aria-label`；`select`、`textarea`、`input` 不可只依赖 placeholder。
- 焦点可见：`focus-visible:outline-none` + 3px sky 柔和 ring/box-shadow，或输入框 `focus:border-sky-500`；不能全局移除 outline 后不补样式。
- 触控目标最小 28×28px（图标按钮）至 32/36px（主操作）；操作间距 ≥ 6px。
- 动效：默认 `transition` 150–200ms；悬停上移仅 `translate-y-0.5`；遵循 `prefers-reduced-motion: reduce`，在专用样式作用域中关闭动画。
- 不得仅用颜色区分状态：配合图标、文案、`aria-*` 或数量。
- 对比度：正文 ≥ 4.5:1；大号文字/非文本 UI ≥ 3:1；弱提示文字使用 `text-slate-500`（不是 slate-300）于白底。

---

## 11. 页面模板与参考实现

| 页面/模块 | 参考文件 | 适用模板 |
|---|---|---|
| 首页 | `frontend/src/pages/HomePage.tsx` | 旗舰渐变 Hero + 大型不对称布局 + 深色主题区 |
| 仪表盘 | `frontend/src/pages/DashboardPage.tsx` | 渐变 Hero + 摘要指标 + 任务卡 + 多维度洞察（时间/阶段/题型） |
| 知识库 | `frontend/src/pages/KnowledgePage.tsx`、`components/knowledge/*` | 紧凑 Hero + OpenWiki 三栏工作台（索引/图谱/阅读器） |
| AI 助教 | `frontend/src/pages/TutorPage.tsx`、`components/tutor/*`、`tutor.css` | 主站同款 Hero + 三栏工作台 + 对话/状态栏杆 |
| 模拟面试 / 面试官 | `frontend/src/pages/InterviewPage.tsx`、`InterviewerAgentsPage.tsx` | 旗舰 Hero + 模式卡 + 侧栏记录 |
| 全局壳 | `frontend/src/App.tsx` | 渐变侧栏 + 磨砂顶栏 + 激活态导航 |

新页面必须优先复用以上页面的 Hero、卡片、指标条、空态、按钮类名模式，而不是从零写一套配色。

---

## 12. 强制变更流程（后续所有前端改动）

1. **先读规范**：修改 `frontend/src/**` 前先阅读本文件；涉及新页面/大改版时同时阅读 `specs/028-frontend-design-system/spec.md` 与对应功能 spec。
2. **先定 spec**：功能或界面行为变更前先更新/新增 `specs/NNN-*/spec.md`（必要遵循 Spec-Driven Development），PR 描述链接 spec 与 AC。
3. **再写代码**：只使用本规范列出的颜色阶梯、Hero 模式、卡片/按钮/表单规范与图标系统；不得引入一次性颜色、字体、阴影或布局模板。
4. **规范本身也是代码**：
   - 如果确实需要新增颜色、组件模式、断点或交互规范，必须在同一变更中更新 `frontend/DESIGN_SYSTEM.md`（提升版本号、注明日期与理由）并同步 `specs/028-frontend-design-system/`。
   - 如果改动影响品牌 Logo/字标，必须先更新 `brand/README.md` 并遵循品牌规范。
5. **验证门禁**（每次前端改动必须全部通过）：
   - `cd frontend && pnpm exec tsc --noEmit`
   - `cd frontend && pnpm exec eslint <改动文件或目录>`
   - `cd frontend && pnpm exec vitest run`
   - `cd frontend && pnpm build`
   - 若改动后端接口/数据：`cd backend && uv run pytest -q && uv run ruff check . && uv run mypy app`
   - 人工检查：浅色 + 深色、桌面 1440/1600、窄屏 1024/760，无水平溢出；键盘 Tab 可达主操作；空/加载/错误状态存在。
6. **PR 自查清单**：
   - [ ] 遵循 sky–violet 主题与 slate 中性色，没有新增一次性色值
   - [ ] Hero 使用规范渐变/眉题/标题层级，且只有一个主 CTA
   - [ ] 卡片圆角（3xl/2xl/xl）、描边、内边距与图标底座一致
   - [ ] 按钮/输入框/分段筛选/标签的状态完整（default/hover/focus/active/disabled）
   - [ ] 空态、加载态、错误态完整，均有下一步动作
   - [ ] 深色模式成对适配并通过对比度检查
   - [ ] 可访问名称、aria、键盘操作与 reduced-motion 未被破坏
   - [ ] 没有修改品牌 Logo 资源；字标与导航激活态符合第 2/8 节
   - [ ] 已更新对应 spec 与本规范（如有新增模式）

---

## 13. 版本记录

| 版本 | 日期 | 变更 |
|---|---|---|
| 1.0.0 | 2026-12-25 | 首次固化：sky–violet 主题、Hero/卡片/按钮/表单/导航/工作台/数据可视化/深色模式/可访问性与强制变更流程 |
