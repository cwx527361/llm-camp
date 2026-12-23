# 011 · Curriculum Redesign — Feature Specification

Status: Draft · Milestone: M1/M2 衔接 · Created: 2026-12-23

## 1. 摘要
重新设计学习模块与学习资源：以「从 Transformer 基础到 LLM 训练」为主线，把 MiniMind 作为贯穿式实践，
把原先按三轨零散排列的单元重组为 6 个递进阶段、18 个学习模块、10 个本地深度单元与 31 道题，
并配套 27 个精选资源与 10 周 / 8 周两套周计划。

## 2. 设计原则
- **先直觉后形式化**：每个单元按“直觉 → 数学推导 → 最小代码 → 对照实验 → 面试追问 → 前沿演进 → 来源”组织。
- **每一步都有实践**：模块明确 MiniMind 实践步骤与验收标准；资源只作输入与扩展阅读，不整站搬运。
- **递进但不孤立**：6 阶段从张量/Tokenizer → 注意力 → 现代架构 → 预训练 → SFT/LoRA/对齐 → 推理与前沿；
  单元前置依赖与模块进度联动。
- **可追溯、可校验、可版本化**：课程地图、资源库、周计划、单元与题目均为可 diff 文件，CI 校验引用完整性。

## 3. 路线结构
| 阶段 | 主题 | 本地深度单元 | 核心模块 | MiniMind 实践 |
|---|---|---|---|---|
| 1 foundation | 基础与 Transformer 直觉 | tokenizer / softmax / 多头注意力 | PyTorch 最小训练循环 | tokenizer 编解码、手写 attention、mask 实验 |
| 2 modern-llm | 现代 LLM 架构组件 | RMSNorm / RoPE / GQA | Transformer Block + SwiGLU | 对照 `model_minimind.py`，跑 RMSNorm/KV Cache 实验 |
| 3 pretrain | 从零预训练 | 语言建模目标与 MiniMind 训练循环 | 预训练实战 | tiny pretrain、loss 曲线与采样记录 |
| 4 posttrain | 指令微调与对齐 | SFT/LoRA、DPO/GRPO/RLVR | 后训练小闭环 | 对照 SFT/LoRA/DPO/GRPO 脚本并复盘 |
| 5 inference | 推理、评测与部署 | 自回归推理、KV Cache、采样 | 评测与本地部署 | `eval_llm.py`、小评测集、PPL/采样对照 |
| 6 frontier | 前沿架构、Agent 与面试冲刺 | —（资源 + 实践） | 前沿架构图、Agent 评测、模拟面试 | 架构演进图、AI 助教评估、项目陈述 |

## 4. 资源库
- `content/resources.yaml`：27 个资源，字段 `id/title/url/kind/language/license/why/tags`；
  涵盖中文教程、官方文档、论文、代码仓、可视化与视频。
- 资源通过 `stage`/`module`/`week` 的 `resource_ids` 被引用，后端返回反向引用（用于资源库筛选与“用于哪些阶段/模块”）。
- 外部资源明确 license 或“见原站”；原始论文标注 arXiv；本地原创内容 MIT。

## 5. 数据与 API
- 新增 `content/curriculum.yaml`：`version/updated_at/title/subtitle/estimated_weeks/how_to_use/stages`；
  stage 含 `id/order/icon/title/short_title/goal/outcomes/est_weeks/modules`；
  module 含 `id/kind/title/summary/est_minutes/unit_ids/resource_ids/outcomes/practice`。
- 新增 `content/plan.yaml`（v2）：`default` 与 `plans`；每 plan 含周次、`stage_id`、`unit_ids`、`resource_ids`、`practice`、`checkpoint`。
- `GET /api/curriculum` 返回合并本地进度的课程地图、资源库（含反向引用）与两份计划。
- 单元前置依赖保持可解释的解锁链：Tokenizer → Softmax → 多头注意力 / RMSNorm → RoPE / GQA → 预训练 → SFT/LoRA → DPO/GRPO → 推理。

## 6. 前端
- `/roadmap` 改版为**学习路线**：
  - 路线总览（阶段数、单元进度、模块数、资源数、使用说明、阶段导航）
  - 周计划切换（10 周 / 8 周），每周展示目标、单元、资源、实践与验收
  - 阶段时间线：模块卡片（类型、时长、状态、产出、进度）、本地深度单元链接、可折叠资源、MiniMind 实践与验收
- 新增 `/resources` 资源库：按阶段、类型与关键词筛选，显示许可、推荐理由、关联阶段/模块。
- 导航与页面文案统一为「学习路线」。

## 7. 内容与验收
- 本地单元 10 个、题目 31 道；每个单元满足六层深度与 ≥3 题（含 ≥1 口述追问链）要求。
- `scripts/validate_content.py` 扩展校验：资源唯一与 URL、阶段/模块/周计划引用完整性、所有单元被恰好映射一次。
- 后端测试覆盖 `/api/curriculum` 结构、资源与计划解析、单元完成后进度同步。
- 前端测试覆盖路线页渲染/计划切换/锁定态、资源库筛选与搜索。

## 8. 非目标
- 本轮不把 18 个模块全部写成 90 个本地单元；资源+实践模块提供可执行的外部输入与验收路径，后续可按模块继续补深度单元。
- 不做在线课程编辑后台；内容仍通过文件与 PR 维护。
