# 007 · Interview Mode — Feature Specification

Status: Implemented（MVP，无 AI 可完整使用） · Milestone: M3 · Created: 2026-12-22

## 1. 摘要
模拟面试与刷题：快问快答、口述题、项目深挖（MiniMind）、系统设计/场景、综合模拟；
计时、追问、评分、报告与弱项回链。

## 2. 目标
- 用「面试节奏」检验掌握度，并给出可执行改进建议。
- 无 AI 也能用（静态题库 + 自评）；有 LM Studio 时增强（追问/评分建议）。

## 3. 模式
- M1 快问快答 rapid：10–20 题，60s/题，选择/填空，自动判分
- M2 口述题 oral：30–90s，自评 0–5，可选 AI 批改
- M3 项目深挖 project：MiniMind / 自写 Transformer 的追问链（预置 + AI）
- M4 系统设计/场景 system：RAG / Agent / 训练系统，20–30 分钟文字作答 + rubric
- M5 综合模拟 full：项目深挖 → 八股 → 口述 → 场景，25–45 分钟

## 4. 用户故事
- US-I01 我选择模式与范围（领域/难度/时长）开始一场模拟。
- US-I02 我在倒计时中作答，超时自动下一题（可配置）。
- US-I03 我看到追问并作答（预置或 AI 生成）。
- US-I04 结束后看到总分、分维度得分、逐题点评、建议复习单元。
- US-I05 我重练错题/弱项，查看历史成绩趋势。
- US-I06 我导出 Markdown 面试报告。
- US-I07 LM Studio 关闭时，项目深挖与口述仍可用预置内容 + 自评。

## 5. 功能需求
- FR-I01 会话状态机：created → in_progress → follow_up → completed / abandoned；
  支持暂停/继续（P1）。
- FR-I02 抽题：按 mode 配置 + 领域、难度、题量、是否含追问；一轮内不重复。
- FR-I03 计时：服务端时间戳 + 前端倒计时；超时可配置为「自动下一题」或「允许补答」。
- FR-I04 作答：选择/填空直接判分；口述/场景文本输入；录音 P2。
- FR-I05 追问：预置 follow_ups 优先；AI 可用时按回答动态生成 1–2 个追问（需 schema）。
- FR-I06 评分：rubric 维度 准确性/结构/深度/表达/追问应对（1–5）；总分 0–100；
  客观题自动，主观题自评 + 可选 AI 建议（以自评为准）；得分关联 domain/tags。
- FR-I07 报告：逐题快照（题干/回答/得分/要点/建议）、弱项 Top、推荐单元链接、Markdown 导出。
- FR-I08 数据：interview_sessions, interview_items, interview_scores
- FR-I09 API：
  POST /api/interviews {mode, config}
  GET /api/interviews/{id}
  POST /api/interviews/{id}/answers
  POST /api/interviews/{id}/next
  POST /api/interviews/{id}/finish
  GET /api/interviews/{id}/report
  GET /api/interviews?mode=&status=
  GET /api/interviews/{id}/report.md
- FR-I10 UI：/interview（模式卡 + 历史 + 趋势）；/interview/:id（考场）；
  /interview/:id/report（报告）。

## 6. 非功能需求
- NFR-I01 无 AI 时全部模式可用。
- NFR-I02 刷新页面可恢复进行中的会话。
- NFR-I03 计时不因标签页切换漂移（服务端时间校准）。

## 7. 验收标准
- AC-I01 rapid 10 题 → 逐题作答 → 完成 → 自动得分与报告。
- AC-I02 口述题超时 → 标记超时并进入下一题（或按配置允许补答）。
- AC-I03 项目深挖含 ≥2 层追问链；无 LM Studio 时用预置追问。
- AC-I04 报告含每维度得分、弱项标签、可点击推荐单元。
- AC-I05 放弃 → archived/abandoned，不计入趋势。
- AC-I06 导出 report.md 可读且含逐题记录。
