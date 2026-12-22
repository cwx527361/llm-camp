# 003 · Learning Loop — Feature Specification

Status: Draft · Milestone: M1 · Created: 2026-12-22

## 1. 摘要
学习闭环：三轨学习地图 → 单元完成 → 五类测验 → FSRS 间隔复习 → 错题本 → 口述练习 → 仪表盘/今日任务 → 导出。

## 2. 目标
- 每天打开即见「今天做什么」（到期复习 + 下一单元 + 1 道口述）。
- 答题即时反馈、解析、来源；答错进入复习队列。
- 进度、正确率、薄弱领域可视化。
- v1.0 支持导出 Anki 与 Markdown 报告。

## 3. 非目标
- 不做社交/排行榜/云同步。
- 不做 AI 自动出题（属 006）。

## 4. 用户故事
- US-L01 (P0) 我能在学习地图看到三轨进度和下一单元。
- US-L02 (P0) 我能学习单元、标记完成、写笔记。
- US-L03 (P0) 我能做单选/多选/填空/代码/口述题并立即看到对错与解析。
- US-L04 (P0) 我能按 FSRS 复习到期题目（Again/Hard/Good/Easy）。
- US-L05 (P0) 我能查看错题本并重做。
- US-L06 (P0) 仪表盘显示今日到期、连续天数、正确率、六维雷达、薄弱标签。
- US-L07 (P1) 我能按 10 周（或 8 周压缩）路线看进度与今日 20 分钟任务。
- US-L08 (P1) 我能导出口述/概念卡到 Anki，导出 Markdown 报告。
- US-L09 (P1) 我能做限时套题（exam mode）看成绩分布。
- US-L10 (P2) 我能做限时口述练习（30–90 秒计时 + 要点自评）。

## 5. 功能需求
- FR-L01 学习地图：按 track/stage 排序；显示 锁定/可学/已完成；进度百分比。
- FR-L02 单元完成：POST /api/units/{slug}/complete；可撤销；记录耗时与置信度(1-5)。
- FR-L03 单元笔记：Markdown，自动保存（debounce）。
- FR-L04 答题引擎：
  - 五种题型交互；即时判分；解析 + 来源；confidence（不熟/模糊/确定）
  - attempts 全记录；代码题调用 004 runner；口述题入口述模式
- FR-L05 FSRS：Scheduler 接口（fsrs 库或自实现）；desired_retention=0.90；
  评分 Again/Hard/Good/Easy；更新 due_at/stability/difficulty；写 review_logs。
  首次答错自动加入复习队列。
- FR-L06 复习队列：按 due_at 排序；显示剩余；完成后预览下次到期。
- FR-L07 错题本：最近一次答错或评分 ≤Hard；可标记「已掌握」；按标签/难度筛选。
- FR-L08 仪表盘：
  - 今日任务（到期数 + 下一单元 + 1 道口述）
  - 连续天数（本地日期）
  - 正确率（7天/30天/全部）
  - 六维雷达（注意力/位置编码/归一化/训练/推理/应用工程）
  - 薄弱标签 Top5
  - 未来 7 天到期预测
- FR-L09 学习计划：content/plan.yaml 定义 10 周与 8 周压缩；按周显示目标与完成度。
- FR-L10 套题模式：按标签/难度抽题、计时、交卷后逐题解析。
- FR-L11 导出：Anki .apkg（genanki）；Markdown 报告（进度/正确率/错题/雷达）。
- FR-L12 日期与 streak 处理：跨午夜不重复计数。

## 6. 非功能需求
- NFR-L01 答题判分 < 50ms（不含代码/口述）。
- NFR-L02 FSRS 结果可复现（固定参数 + 测试向量）。
- NFR-L03 写操作事务化；SQLite WAL；并发不丢进度。
- NFR-L04 空状态（无内容/无到期/无错题）有引导。

## 7. 数据模型（新增）
unit_progress, unit_notes, question_attempts, fsrs_cards, review_logs,
mistakes, daily_stats, exam_sessions, exam_answers, study_plan_progress

## 8. 验收标准
- AC-L01 新用户打开首页 → 有今日任务、三轨进度或明确空状态。
- AC-L02 单选答错 → 显示解析/来源，进入复习队列与错题本。
- AC-L03 到期题评 Good → due 按 FSRS 更新，刷新后保持。
- AC-L04 30 天数据 → 雷达/正确率/streak 与 attempts 聚合一致（单测）。
- AC-L05 单元完成 → 地图进度更新并解锁后续单元。
- AC-L06 导出 Anki → .apkg 可被 Anki 打开，含题干/答案/来源。
- AC-L07 代码题 → 走 004 runner 并回填结果。
- AC-L08 口述题 → 30 秒计时 → 显示要点 → 自评 0–5。
