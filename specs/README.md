# Specs

| # | Feature | 状态 | 里程碑 |
|---|---|---|---|
| 001 | platform-foundation | Draft | M0 |
| 002 | content-system | Draft | M1 |
| 003 | learning-loop | Draft | M1 |
| 004 | labs | Draft | M2 |
| 005 | mac-training | Draft | M2 |
| 006 | ai-tutor | Draft | M3 |
| 007 | interview-mode（模拟面试：模式/限时/评分/报告 + AI 考官/简历诊断/联网出题） | Implemented | M3 |
| 008 | frontier-radar（前沿雷达：筛选/来源/关联单元/已读收藏 + 关键词订阅/定时检索） | Implemented | M4 |
| 009 | craft-release | 待写 | M5 |
| 010 | ai-companion（单元内 AI 陪学） | Draft | M3 |
| 011 | curriculum-redesign（从 Transformer 到 LLM 训练路线） | Draft | M1/M2 |
| 012 | in-platform-lessons（站内讲义，全部模块平台内学习） | Draft | M1/M2 |
| 016 | learning-spaces（多学习空间 · 三主一辅 T/L/E/F · Starter 桥接） | Draft | M1/M3 |
| 017 | knowledge-vault（个人知识库 Vault：文件真源 + 双向链接 + 搜索） | Draft | 个人知识 OS P1 |
| 018 | home-page（首页项目介绍界面） | Implemented | M1 产品化 |
| 019 | unified-icons（全站统一自绘 SVG 图标系统） | Implemented | M1 产品化 |
| 020 | navigation-layout（侧栏分组折叠与整体布局刷新） | Implemented | M1 产品化 |
| 021 | resources-redesign（资源库界面统一与卡片美化） | Implemented | M1 产品化 |
| 022 | interview-layout（模拟面试主页排版优化：两栏工作区 + 推荐模式） | Implemented | M3 产品化 |

约定：
- 每个特性目录：`spec.md`（做什么/为什么 + 验收标准）、`plan.md`（怎么做）、`tasks.md`。
- 改动行为前先改 spec；PR 描述必须链接对应 spec 与 AC 编号。
- Constitution 位于 `.specify/memory/constitution.md`（修订需 ADR）。
