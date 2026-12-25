# LLM Camp

<img src="brand/logo-primary.svg" alt="LLM Camp — 个人学习空间 · 知识沉淀" width="460" />

[![CI](https://github.com/cwx527361/llm-camp/actions/workflows/ci.yml/badge.svg)](https://github.com/cwx527361/llm-camp/actions/workflows/ci.yml)

本地运行的个人学习空间与知识沉淀平台：把 transformers.run、minimind.wiki、MiniMind 与 2026 前沿技术，做成可学、可练、可测、可面试、可沉淀的本地工作台。

> 品牌标识与使用规范见 [brand/README.md](brand/README.md)。
>
> 前端界面统一遵循 [frontend/DESIGN_SYSTEM.md](frontend/DESIGN_SYSTEM.md)；后续前端页面与组件改动必须先阅读该规范。

- 技术栈：FastAPI + SQLite + React/Vite + LM Studio（可选）
- 开发方式：Spec-Driven Development（[Spec Kit](https://github.com/github/spec-kit)）
- 数据全部保存在本机 `data/`，服务只绑定 `127.0.0.1`

## 状态

| 里程碑 | 内容 | 状态 |
|---|---|---|
| M0 | Platform foundation（骨架、配置、CI） | ✅ 已完成 |
| M1 | 内容系统 + 学习闭环 | 🚧 进行中（学习路线：6 阶段 18 模块、10 个深度单元 + 8 篇站内讲义 / 31 题；已新增学习空间、工具框架注册表与个人知识库 Vault MVP） |
| M2 | 实验室 + Mac 小模型训练 | 🚧 进行中（004-labs 第一批已落地；005-mac-training 待做） |
| M3 | AI 助教 + 模拟面试 | 🚧 进行中（006-ai-tutor、007 模拟面试 + AI 面试官已落地） |
| M4 | 前沿雷达 + 深度内容 | 🚧 进行中（008 前沿雷达 MVP 已落地） |
| M5 | 打磨与 v1.0 | ⏳ |

## 当前已实现（M0 + M1 + 004 labs + 006 AI 助教 + 010 AI 陪学 + 011 路线改版 + 012 站内讲义 + 016 学习空间 + 017 知识库）

- 学习路线改版：从 Transformer 基础到 LLM 训练的 6 阶段 / 18 模块，按周计划（10 周 / 8 周）与 MiniMind 实践步骤逐步推进
- **全部模块可在平台内学习**：10 个深度单元 + 8 篇自包含站内讲义（PyTorch 循环、Block/SwiGLU、预训练实战、后训练复盘、评测部署、前沿架构、RAG/Agent、模拟面试），外部资源仅作延伸阅读
- **多学习空间体系**：`/spaces` 空间地图包含 Starter 桥接、LLM 核心、Agent 工程、知识工程、数据工程、项目管理、架构 7 个空间；统一「三主一辅」——理论线 T / 实验落地线 L / 工程实践线 E + 工具与框架辅线 F；32 个共享工具框架卡按空间引用；LLM 核心已上线并继承原有学习进度，其余空间为可扩展规划骨架
- **个人知识库 Vault（MVP）**：`/knowledge` 支持原子笔记新建/编辑/删除、标签、来源引用、Markdown + LaTeX 预览、`[[标题]]` 双向链接、反向链接与搜索；`vault/notes/*.md` 为文件真源，SQLite 为可重建索引，个人笔记默认被 `.gitignore` 忽略、不进入公共仓库
- **项目首页介绍**：`/` 展示 LLM Camp 定位、核心功能、三主一辅学习模型、7 个学习空间与快捷入口；今日仪表盘迁移到 `/dashboard`
- **侧栏与布局刷新**：6 个主入口 + 可折叠「学习与复习」「面试与前沿」工具组 + 底部设置/主题；顶栏精简，减少菜单噪音
- **模拟面试（MVP）**：`/interview` 支持快问快答 / 口述题 / 项目深挖 / 系统设计 / 综合模拟 5 种模式；限时作答、客观题自动判分、主观题自评与参考要点/追问链、分维度得分、弱项标签、推荐复习单元与 Markdown 报告导出
- **模拟面试排版刷新**：Hero 集成面试仪表，AI 面试官渐变横幅，综合模拟推荐主卡 + 其余模式 2×2 等宽卡；面试记录与引导收拢到右侧吸顶栏，移动端自动单列
- **AI 面试官（简历 × 公司 × JD）**：`/interview/ai` 支持上传 PDF/DOCX/TXT/MD 或粘贴简历；AI 简历诊断（五维评分、风险、缺失关键词、不虚构事实的改写建议）；按目标公司/岗位/JD 出题，联网搜索面经线索（Bing RSS 主路径 + HTML/DDG 回退）；大模型考官逐题评分、按回答追问一次并生成逐轮复盘报告与 Markdown 导出
- **前沿雷达**：`/frontier` 包含 27 条已验证精选条目（另有 1 条草稿候选不进入主列表），支持关键词订阅、arXiv / Hacker News 定时检索与手动刷新、自动摘要卡片；按方向/面试相关度/关键词筛选，展示来源、面试问法与关联基础单元，支持已读/收藏与单元页相关前沿
- **统一图标系统**：41 个自绘 SVG 图标（24×24 网格 / 1.8px 圆角描边 / `currentColor`），替换全站 emoji；空间与学习路线阶段的 `icon` 使用字符串 ID，由内容校验脚本约束
- **学习资源库改版**：与首页/学习空间统一视觉语言——渐变 Hero、分组筛选工具栏、按资源类型着色的卡片；平台内学习为主动作，原文链接作为核对入口
- 深度内容：10 个本地单元 / 31 道题，覆盖 Tokenizer、Softmax、多头注意力、RMSNorm、RoPE、GQA、预训练、SFT/LoRA、DPO/GRPO、推理与采样
- 学习资源库：27 个精选课程/论文/代码/可视化资源，按阶段、类型、关键词筛选；每个资源提供“在平台内学习”主入口与原文核对链接
- 单元页：Markdown + KaTeX 渲染、完成 / 撤销完成、信心记录、笔记自动保存
- 随堂测验：单选、多选、填空、口述（60 秒计时 + 要点自评）即时判分与解析
- 间隔复习：自实现 FSRS 调度，Again / Hard / Good / Easy 评分与到期队列
- 错题本：自动收集答错或评分 ≤ Hard 的题，可重做、可标记已掌握
- 仪表盘：今日任务、连续天数、7/30 天正确率、六维雷达、薄弱标签、未来 7 天到期预测
- 设置页：LM Studio 端点与模型名配置（不可用时核心学习流程不受影响）
- 可视化实验室：Softmax 温度、Attention 热力图、RoPE 旋转、KV Cache 计算器、采样策略实验台
- 代码判分：Softmax / Attention / RMSNorm / GQA KV Cache 四个 Python 实验，本地临时目录 pytest 判分、三级提示、运行历史
- CPU 实验台：3 个纯标准库 JSON 实验（Softmax 数值稳定、RMSNorm vs LayerNorm、KV Cache 对照），输出表格与图表
- AI 助教：LM Studio / OpenAI 兼容端点连接检测（3 秒超时）、SSE 流式答疑、停止生成、会话历史持久化与删除
- 本地 RAG：单元 / 题目 / 前沿内容按标题切块写入 SQLite FTS5，流式回答附可点击引用；无依据时明确提示
- AI 出题与审核：生成变式题 → 草稿箱编辑 / 采纳为题库 draft / 丢弃
- 口述批改与学习建议：rubric 分维度评分 + 缺失要点 + 追问；20 分钟今日计划可加入仪表盘任务
- 设置页：测试已保存连接、列出可用模型、非 localhost 端点外发警告
- AI 陪学：每个单元右侧常驻陪学面板，整章 / 单章节一键 AI 讲解、章节标题旁「AI 讲解」入口、连续追问与引用、历史会话恢复、新对话与离线降级

## 快速开始

前置：macOS + [uv](https://docs.astral.sh/uv/) + Node 20+ + pnpm；LM Studio 可选。

```bash
make setup
make dev        # 后端 http://127.0.0.1:8000，前端 http://localhost:5173
```

API 文档：http://127.0.0.1:8000/docs

## 常用命令

```bash
make doctor          # 检查本机工具 / 端口 / LM Studio
make test            # 后端测试 + 内容校验 + 前端测试
make lint            # ruff + mypy + eslint
make build           # 前端构建
```

## 目录结构

```
backend/       FastAPI 后端 + SQLite + Alembic
frontend/      React + Vite + TypeScript 前端
content/       学习单元 / 题库 / 前沿条目（M1 起）
labs/          代码实验与可视化（M2 起）
training/      Mac 小模型训练包（M2 起）
specs/         SDD 规格工件（001–009）
scripts/       校验与同步脚本
docs/          架构文档与 ADR
data/          本地数据（gitignore）
```

## 许可

代码 MIT；第三方内容/代码保留原许可，见 `THIRD_PARTY_NOTICES.md`。
