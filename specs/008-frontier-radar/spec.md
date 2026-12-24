# 008 · Frontier Radar — Feature Specification

Status: Implemented（MVP，精选种子内容 + 已读/收藏） · Milestone: M4 · Created: 2026-12-22

## 1. 摘要
「2026 前沿雷达」：可筛选、可追溯、与基础单元互链的前沿技术条目库，把最新技术
（MLA/DSA/SWA、MoE、RLVR/GRPO、Agentic RL、Context/Harness、MCP 等）映射回基础知识。

## 2. 目标
- 每条前沿：一手来源、有日期、有面试相关度、能跳到对应基础单元。
- 每周可维护：候选 → 审核 → 验证；不自动发布。
- 回答「这技术该不该学 / 面试怎么问」。

## 3. 内容模型（content/frontier/*.yaml）
id, title, date, category(architecture|training|inference|agent|eval|safety|data),
source_type(paper|tech_report|blog|release), source_url(必填), additional_sources[],
summary(≤100字), why_it_matters, interview_angle(面试怎么问),
interview_relevance(1-5), linked_units[], tags[],
status(draft|verified|deprecated), verified_at, added_by

## 4. 种子条目（v1 ≥20 条）
- 架构：MLA、DeepSeek Sparse Attention (DSA)、SWA、GQA/MQA 对比、
  MoE 稀疏度（总参 vs 激活参）、Gated DeltaNet / 线性注意力混合
- 训练：GRPO、RLVR、DPO/PPO/GRPO 工程差异、Agentic RL、
  Multi-Harness RL / Multi-Session RL
- 推理：KV Cache 压缩、PagedAttention、投机解码、量化（FP8/4bit）
- 应用：Context/Harness、MCP、长程 Agent 记忆、Evals/红队
每条必须 link ≥1 个基础单元（如 MLA → attention/mha；GRPO → dpo/ppo）。

## 5. 功能需求
- FR-F01 列表筛选：GET /api/frontier?category=&status=&min_relevance=&tag=&q=
- FR-F02 详情：GET /api/frontier/{id}（why_it_matters / interview_angle / linked_units）
- FR-F03 阅读进度：POST /api/frontier/{id}/read（read/saved）持久化
- FR-F04 「加入计划」：一键加入今日/本周阅读任务，或提示去学关联单元（P1）
- FR-F05 审核流：draft 不进主列表（或折叠）；人工改 verified；过期改 deprecated 保留链接
- FR-F06 候选收件箱：scripts/sync_sources.py --frontier 拉 arXiv/HF Blog/GitHub Releases
  元数据到 content/frontier/_inbox/（draft），人工确认后才 verified
- FR-F07 校验：source_url/date 必填、linked_units 存在、relevance 1–5、source_url 去重
- FR-F08 UI：/frontier 时间线 + 筛选 + 详情；单元页显示「相关前沿」
- FR-F09 统计：各 category 数量、verified 比例；仪表盘显示「本周新前沿」

## 6. 非功能需求
- NFR-F01 无外网也能浏览已有条目。
- NFR-F02 自动抓取只产 draft，不改主列表。
- NFR-F03 保留来源链接与日期，删除/过期可追溯。

## 7. 验收标准
- AC-F01 筛选 category=agent + min_relevance=4 返回正确子集。
- AC-F02 draft 不出现在主列表；改 verified 后出现。
- AC-F03 每个 verified 条目都能跳到 ≥1 个存在的关联单元。
- AC-F04 重复 source_url 被校验拒绝。
- AC-F05 阅读/收藏状态刷新后保留。
- AC-F06 单元页显示关联前沿条目。
