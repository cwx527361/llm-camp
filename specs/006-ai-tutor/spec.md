# 006 · AI Tutor — Feature Specification

Status: Draft · Milestone: M3 · Created: 2026-12-22

## 1. 摘要
通过 LM Studio 的本地 OpenAI 兼容 API 提供四类能力：答疑（带引用）、出题（结构化草稿）、
口述批改（rubric）、学习建议；LM Studio 不可用时优雅降级。

## 2. 目标
- 回答基于本地内容库（RAG），不胡编；引用可点击。
- 生成题目可审核后入库；批改只作参考，保留自评。
- AI 请求只发往用户配置的端点（默认 localhost:1234）。

## 3. 非目标
- 不托管模型、不自动下载模型。
- v1 不做语音转写（P2 可选）。
- 不做云同步/多用户。

## 4. 用户故事
- US-G01 我在设置页测试 LM Studio 连接并看到可用模型。
- US-G02 我对某单元提问，得到带来源引用的流式回答。
- US-G03 我让 AI 为一个单元出 5 道变式题，审核/采纳进题库草稿。
- US-G04 我提交口述题文字答案，得到分维度评分与改进建议。
- US-G05 我让 AI 根据到期/薄弱数据生成今日 20 分钟计划。
- US-G06 LM Studio 关掉时不受影响，页面给出友好提示。

## 5. 功能需求
- FR-G01 Provider：OpenAI 兼容客户端（httpx），base_url 可配；
  支持 GET /v1/models、POST /v1/chat/completions（stream）、POST /v1/embeddings；
  JSON Schema 结构化输出；超时/重试/取消。
- FR-G02 状态：GET /api/tutor/status → connected, models[], config summary；
  设置页「测试连接」。
- FR-G03 RAG：
  - 索引：单元正文、题目解析、前沿条目（可选用户笔记）
  - 切块：标题感知，约 400–800 tokens；sqlite-vec 向量 + FTS5；RRF 融合
  - 增量索引：content sync 后自动 reindex；无 embedding 模型时退化为 FTS5
  - 输出：正文 + citations[{source_type, source_id, title, url, anchor}]
  - 提示词：仅依据检索上下文陈述事实；无依据要说明；禁止伪造引用
- FR-G04 模式：
  1) chat：答疑/解释代码/讲解题目，SSE 流式，可注入单元/题目上下文
  2) generate_questions：unit_id + n + 难度 → 结构化题目 JSON → 校验 → ai_drafts(status=draft)
  3) grade_oral：口述题 + 用户作答 → rubric 分数、命中/缺失要点、改进答案、追问
  4) study_plan：到期数/薄弱标签 → 20 分钟计划（可一键加入今日任务）
- FR-G05 安全与诚实：
  - 无检索命中 → 明确提示「内容库中没有找到依据」
  - AI 产物标注「AI 生成 · 请核对」；不直接进入 verified 题库
  - llm_base_url 非 localhost 时设置页显示外发警告
- FR-G06 数据：tutor_sessions, tutor_messages(citations_json), ai_drafts, rag_chunks
- FR-G07 API：
  GET /api/tutor/status
  POST /api/tutor/chat（SSE）
  POST /api/tutor/generate-questions
  POST /api/tutor/grade-oral
  POST /api/tutor/study-plan
  POST /api/rag/reindex
  GET/DELETE /api/tutor/sessions
- FR-G08 UI：/tutor（模式切换、会话列表、流式回答、引用卡片、停止生成）；
  题目草稿审核页；设置页连接测试。

## 6. 非功能需求
- NFR-G01 LM Studio 不可达时 3s 内失败并提示，不阻塞界面。
- NFR-G02 流式首 token 尽快显示；可取消。
- NFR-G03 结构化输出校验失败自动重试 ≤1 次，再失败报错。
- NFR-G04 对话与草稿本地持久化。

## 7. 验收标准
- AC-G01 关闭 LM Studio → /tutor 显示「未连接」，学习/复习/测验完全可用。
- AC-G02 启动 LM Studio + 模型 → 测试连接列出模型，可切换。
- AC-G03 单元提问 → 流式输出 + ≥1 条可点击引用；无依据问题回答「未找到依据」。
- AC-G04 生成 5 道题 → schema 校验通过 → 草稿箱可见 → 可编辑/采纳/丢弃。
- AC-G05 批改口述 → 分维度分数 + 缺失要点，与 key_points 一致合理。
- AC-G06 学习建议 → 20 分钟计划，可加入今日任务。
- AC-G07 会话历史刷新后仍在；可删除。
