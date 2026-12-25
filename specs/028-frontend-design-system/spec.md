# 028 · Frontend Design System — Feature Specification

Status: Implemented · Milestone: M1 产品化 · Created: 2026-12-25

## 1. 摘要
将近期形成的 sky–violet 清爽主题（仪表盘、知识库 OpenWiki 三栏工作台、AI 助教工作台、模拟面试与侧栏导航）固化为 LLM Camp 前端设计规范，作为后续所有前端页面/组件/主题改动的统一依据。

## 2. 规范文件
- 唯一视觉规范：[`frontend/DESIGN_SYSTEM.md`](../../frontend/DESIGN_SYSTEM.md)
- 仓库级执行约定：[`AGENTS.md`](../../AGENTS.md)
- 品牌资产规范：[`brand/README.md`](../../brand/README.md)

## 3. 覆盖范围
1. 设计原则与禁止事项
2. 品牌字标与 Logo 使用边界
3. Color tokens（slate / sky / violet / semantic / hero gradient / data-viz palette，浅色 + 深色）
4. 字体、字号阶梯与文案规则
5. App Shell、页面容器、间距与响应式断点
6. 圆角、描边、阴影与层级
7. 核心组件模式：Hero、卡片、tinted 任务卡、按钮、表单/筛选、指标卡、状态标签、空/加载/错误态、AI/对话、数据可视化/知识图谱、弹窗/浮层/工作台
8. 侧栏导航与深色模式
9. 可访问性与动效
10. 参考页面模板
11. 强制变更流程与 PR 自查清单

## 4. 执行规则
- 所有后续 `frontend/src/**` 改动必须遵循 `frontend/DESIGN_SYSTEM.md`。
- 新增颜色、模式、断点或交互规范必须同步更新设计规范与本 spec。
- 修改 Logo/字标必须同时更新 `brand/README.md` 并遵循品牌规范。
- 每次前端改动必须通过 TypeScript、ESLint、Vitest、`pnpm build`，并人工检查浅/深色与窄屏。

## 5. 验收标准
- AC-DS01 仓库内存在唯一、可检索的前端设计规范文档，覆盖色彩、字体、布局、组件、导航、深色模式、可访问性与变更流程。
- AC-DS02 根目录存在仓库级执行约定，明确要求后续前端改动必须先阅读并遵循该规范。
- AC-DS03 规范与当前已实现的仪表盘、知识库、AI 助教、模拟面试及侧栏主题一致，不包含未落地的强制要求。
- AC-DS04 规范中的验证命令与实际可运行脚本一致，并记录版本与变更流程。
