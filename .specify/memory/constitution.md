# llm-camp Constitution

> Version: 1.0.0 · Ratified: 2026-12-22 · License: MIT
> 修改本文件必须走 ADR（docs/adr/）并提升版本号。

## 核心原则

### I. Local-First & Privacy by Default（本地优先）
- 所有学习数据（进度、笔记、答题、训练运行）保存在本机 `data/`，SQLite + 文件，不上传。
- 服务只绑定 `127.0.0.1`；无遥测、无统计、无强制联网。除用户显式点击来源链接外，不发起外部请求。
- AI 能力依赖本地 OpenAI 兼容端点（默认 LM Studio `http://localhost:1234/v1`）；
  端点不可用时核心学习流程必须完整可用（降级为 FTS5 检索 + 静态评分）。

### II. Spec Before Code（规格驱动，不可协商）
- 任何功能先有 `specs/NNN-*/` 工件：spec.md（做什么/为什么 + 验收标准）→ plan.md → tasks.md。
- PR 必须关联 spec 并声明满足的验收标准；未更新 spec 的行为变更不予合入。
- 冲突裁决顺序：Constitution > spec > plan > tasks > code。

### III. Depth Over Volume（深度优先）
- 每个核心单元必须包含六层：直觉 → 数学推导 → 最小代码 → 对照实验 → 面试追问链 → 前沿演进。
- 深度 KPI 由 `scripts/validate_content.py` 在 CI 强制：
  ≥1 推导/公式、≥1 可运行代码或 lab、≥3 道题（含 ≥1 口述追问链）、≥1 来源链接。
- 无出处不内容：每条外部结论/题目必须带 `source_url` 与 `license` 字段。

### IV. Mac-First, Real Training（Mac 优先，真实训练）
- Apple Silicon 是一等公民：必须能在 MPS 上真实训练小模型（Pretrain / SFT），
  含实时指标、checkpoint、续训、停止。
- 提供经过校准的预设：在 16GB Apple Silicon 上数分钟内完成 Tiny 预设；
  超硬件能力的预设必须显式警告。
- CUDA 可选（Linux/云端），任何核心学习功能不得以 CUDA 为前提。
- 训练以独立子进程运行，同一时间只允许一个任务，具备时间/内存/磁盘保护。

### V. Correctness, Reproducibility, Testability（正确、可复现、可测试）
- 固定随机种子；每次运行持久化 config + metrics.jsonl，使运行可对比。
- 核心逻辑必须有自动化测试（pytest / Vitest）；CI 门槛：lint、type-check、unit test、内容校验、build。
- 代码执行沙箱化：超时、临时目录、无 shell；实验命令白名单。

### VI. Craft & Accessibility（打磨与可访问性）
- 键盘优先、屏幕阅读器友好、浅/深色、1280px 以上响应式。
- 每个异步操作有 loading / empty / error 状态，无死路。
- 中文优先（zh-CN）；代码、标识符、commit 用英文。

## 技术约束
- 后端：Python 3.11+、FastAPI、SQLAlchemy 2、Alembic、SQLite（WAL/FTS5/sqlite-vec）、uv。
- 前端：React + TypeScript + Vite、Tailwind + shadcn/ui、TanStack Query/Router、Monaco、ECharts、KaTeX。
- 训练：PyTorch（MPS / CPU / CUDA），原生 GPT（Pre-RMSNorm、RoPE、GQA、SwiGLU），不依赖重型训练框架。
- AI：LM Studio OpenAI 兼容 API；Provider 抽象，可替换任意 OpenAI 兼容端点。
- 测试：pytest、Vitest、Playwright；CI 在 ubuntu-latest 与 macos-latest 双跑。
- 许可：MIT；第三方保留原许可，统一记录于 `THIRD_PARTY_NOTICES.md`。

## 治理
- 修订需 ADR + 版本提升；PR 描述引用本文件条款。
