# 012 · In-Platform Lessons — Feature Specification

Status: Draft · Milestone: M1/M2 衔接 · Created: 2026-12-23

## 1. 摘要
解决外部资源只能以链接形式出现、学习需要频繁跳出平台的问题：为每个没有本地深度单元的模块提供**站内讲义**，
让 18 个学习模块全部可以在平台内完成学习、标记进度；外部资源降级为可选的延伸阅读与原文核对入口。

## 2. 目标
- 每个模块至少有一种平台内学习载体：深度单元（unit）或站内讲义（lesson）。
- 站内讲义自包含：目标、核心概念、可运行示例/步骤、自测与参考答案、延伸阅读。
- 讲义阅读进度持久化，并与模块、阶段、总进度和 10/8 周计划联动。
- 资源库与路线卡片把“在平台内学习”作为主入口，外部链接只是补充。

## 3. 功能需求
- FR-L01 `content/lessons/<module_id>.md`：frontmatter 含 `id/module_id/title/summary/est_minutes/objectives/source_ids/version`，
  正文包含讲解、代码示例、`## 自测与参考答案`、`## 延伸阅读`。
- FR-L02 8 个资源型模块均提供站内讲义：`m01-pytorch-basics`、`m08-block-swiglu`、`m10-pretrain-practice`、
  `m13-posttrain-capstone`、`m15-evaluation-deployment`、`m16-frontier-models`、`m17-agent-engineering`、`m18-interview-capstone`。
- FR-L03 数据：`lesson_progress(lesson_id, status, completed_at, updated_at)`（迁移 0005）。
- FR-L04 API：
  - `GET /api/lessons/{lesson_id}`：讲义正文、模块/阶段信息、实践、资源、前后讲义、进度。
  - `POST /api/lessons/{lesson_id}/complete`、`DELETE /api/lessons/{lesson_id}/complete`。
  - `GET /api/curriculum`：模块附带 `lesson` 与 `learning_mode=lesson`；模块/阶段/总进度同时计入单元与讲义；
    计划周返回解析后的 `lessons`；资源引用模块带 `href`。
- FR-L05 前端：
  - `/lessons/:lessonId` 站内讲义页：正文 Markdown、完成/撤销、MiniMind 实践、延伸资源、上一篇/下一篇。
  - 学习路线模块卡显示“站内讲义 · 约 N 分钟 · 开始学习 →”，进度与状态与讲义联动。
  - 周计划周卡展示站内讲义链接。
  - 资源库卡片主按钮“在平台内学习”，外部原文链接降为次要入口。
- FR-L06 内容校验：校验讲义 frontmatter、正文字数、代码/示例、自测与延伸阅读、资源引用存在；
  同时强制“每个无 unit 的模块必须有对应 lesson”。

## 4. 验收标准
- AC-L01 打开任意模块，要么有可点击的本地深度单元，要么有可点击的站内讲义，无需离开平台即可学习。
- AC-L02 `GET /api/lessons/m01-pytorch-basics` 返回完整正文、进度与资源；完成后课程地图模块/阶段/总进度更新。
- AC-L03 撤销讲义完成状态后进度回退，可与单元完成状态组合统计。
- AC-L04 资源库中每个资源提供“在平台内学习”入口，原文链接仍保留用于核对与许可追溯。
- AC-L05 校验脚本与后端/前端测试覆盖上述行为。
