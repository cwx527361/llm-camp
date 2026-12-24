# 016 · Learning Spaces & Lanes — Feature Specification

Status: Draft · Milestone: M1/M3 平台化 · Created: 2026-12-24

## 1. 摘要
把平台从单一 LLM 课程升级为可扩展的个人学习空间体系：以 **Starter 桥接层** 为入口，
每个空间统一使用 **理论线（T）/ 实验落地线（L）/ 工程实践线（E）** 三条主线和 **工具与框架辅线（F，三主一辅）**，
支持新手模式、掌握度门禁、项目实践和知识/经验沉淀。首个已落地空间为现有 `llm-core`，其余空间先建成可浏览、可扩展的空间骨架。

## 2. 空间与线

### 2.1 空间结构
- `starter`（桥接）：0 起点环境、Python/终端/Git/JSON/YAML/HTTP/学习法。
- `llm-core`（核心）：现有 Transformer → 训练 → 后训练 → 推理课程，状态 `active`，继承现有 `/roadmap` 内容与进度。
- `agent-engineering`：Prompt/Context、RAG、MCP、A2A、Loop/Harness、Memory/RSI、安全与评测。
- `knowledge-engineering`：知识模型/本体、原子笔记、经验卡、链接/MOC、知识检索与治理。
- `data-engineering`：数据建模、来源接入、快照/管线、索引、质量/血缘、备份与隐私。
- `project-management`：范围/WBS/依赖/风险/复盘/作品集，贯穿全部空间。
- `architecture`：架构质量属性、模块边界、接口契约、数据流、演进/技术债、架构评审与 ADR。

### 2.2 三主一辅
- **T 理论线**：Why/What；讲义、公式、协议、架构、取舍、口述与测验。
- **L 实验落地线**：How/Verify；最小实验、代码判例、对照实验、原型。
- **E 工程实践线**：Build/Ship/Run；真实项目交付、测试/评测、文档、发布、复盘。
- **F 工具与框架辅线**：工具/SDK/框架的最小用法、坑、选型与集成；不单独占主线进度，按需引用共享框架卡。
- 边界：方法论/协议规范归 T；SDK/库/工具归 F；用它们交付真实产出归 E。

### 2.3 空间元数据（`content/spaces/<id>/space.yaml`）
`id/name/icon/kind/order/status/tagline/goal/outcomes/prerequisites/related_spaces/lanes/toolkit_refs/curriculum_source/estimated_weeks/audience/mastery`。
`lanes` 必填 `theory/lab/engineering` 三组 `{summary, outcomes}`。

### 2.4 工具与框架注册表（`content/frameworks/registry.yaml`）
每个框架：`id/name/kind/summary/official_url/used_by_spaces`；空间只通过 `toolkit_refs` 引用，避免每个空间重复教同一框架。

### 2.5 掌握度与新手支持（设计要求，章节阶段逐步落地）
- 掌握度：认识 → 理解 → 会做 → 会交付 → 会迁移/会教；T/L/E/F 各自有证据门禁。
- Starter + 诊断 + 新手 Guided 模式：默认只推进当前 T→L→E 小闭环，F 工具卡按需出现；高级模式显示完整地图。
- 每个空间须有可验收工程交付物；E 完成不等同于“已读”。

## 3. API
- `GET /api/spaces`：空间列表（含 `progress`、`lane_summaries`、`framework_count`、`status`）。
- `GET /api/spaces/{space_id}`：空间详情（解析后的前置/相关空间、三条主线、解析后的 F 框架卡、`curriculum_available`）。
- 已落地空间 `llm-core` 继承现有 `/api/curriculum` 进度：`progress` 来自当前单元+站内讲义统计。

## 4. 前端
- 导航新增「学习空间」。
- `/spaces`：空间地图卡片（状态、定位、核心产出、三条线摘要、工具框架数量、前置/相关空间、进度）。
- `/spaces/:spaceId`：空间总览（目标、产出、先修、三条主线、F 工具框架卡、掌握度路径）；`llm-core` 显示已有进度与「进入学习路线」入口。
- 规划中的空间展示空间定位与三主一辅结构，不伪造已完成章节；章节将在后续按空间逐步落地。

## 5. 内容校验
- 校验空间唯一 ID、顺序、三主线完整、前置/相关空间存在、`toolkit_refs` 存在于框架注册表。
- 校验框架唯一 ID、URL、`used_by_spaces` 存在。
- `llm-core` 的 `curriculum_source` 必须存在。

## 6. 验收标准
- AC-S01 `/api/spaces` 返回 starter、llm-core、agent-engineering、knowledge-engineering、data-engineering、project-management、architecture。
- AC-S02 `/spaces` 卡片可浏览全部空间；`llm-core` 显示真实学习进度并可进入 `/roadmap`。
- AC-S03 `/spaces/agent-engineering` 等详情展示 T/L/E 三条主线与 F 工具框架。
- AC-S04 完成一个 llm-core 单元/讲义后，空间进度同步变化。
- AC-S05 新增空间只需增加 `space.yaml` 与框架引用，无需改平台代码；校验脚本能发现缺失引用。
- AC-S06 后端/前端测试与内容校验通过。
