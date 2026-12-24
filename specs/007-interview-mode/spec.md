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

## 8. 新增实现：AI 面试官 · 简历 × 公司 × JD

### 8.1 简历管理
- 上传方式：文件（PDF / DOCX / TXT / Markdown，最大 8MB）base64 JSON 上传，或直接粘贴文本。
- 解析：pypdf 提取 PDF 文本（扫描 PDF 提示改为粘贴/DOCX/TXT）；python-docx 提取段落与表格；文本/Markdown 直接读取。
- 存储：`resumes(id, filename, content_type, title, text_md, text_hash, size_bytes, diagnosis_json, diagnosed_at, timestamps)`。
- API：`POST /api/resumes`、`POST /api/resumes/text`、`GET /api/resumes`、`GET /api/resumes/{id}`、`DELETE /api/resumes/{id}`。

### 8.2 简历诊断
- `POST /api/resumes/{id}/diagnose`（可选 company / role / jd）。
- 大模型按 5 个维度评分：岗位匹配、经历与项目深度、量化成果、技能表达、结构与可读性；
  输出 overall_score、summary、sections、strengths、risks、missing_keywords、rewrite_suggestions、next_actions。
- 约束：只依据简历真实信息，不编造经历或数字；改写建议保留原有事实。诊断结果持久化到简历。

### 8.3 联网搜索 + 个性化面试计划
- 搜索：Bing RSS（`format=rss`，主路径，重试 1 次）→ Bing HTML → DuckDuckGo HTML 回退；无需 API Key。
- 查询：由 JD/简历提取关键词构造 1–2 条查询（如技能关键词 + 面试题、公司 + 岗位 + 面经）；
  联网只发送公司、岗位、技能关键词，不发送简历全文。
- `POST /api/ai-interviews/plan`：输入 resume_id/company/role/jd/question_count(3–10)/search_web；
  LLM 结合简历、JD、搜索线索输出 match_analysis(strengths/gaps/fit_score)、interview_strategy 与题目清单
  （category、question、why_ask、reference_points、follow_up_hint、source_refs、difficulty）。
- 搜索结果与错误记录在 plan 中；搜索全部失败时仍可基于简历与 JD 生成计划。
- 隐私：简历内容只发送到用户当前配置的 LLM 端点（默认本机 LM Studio）；搜索请求不包含简历全文。

### 8.4 大模型考官（逐题问答）
- `POST /api/ai-interviews` {plan_id} 创建会话；`GET /api/ai-interviews/{id}` 获取当前待回答问题与上一轮评估。
- `POST /api/ai-interviews/{id}/answers` {answer}：
  - 大模型作为考官基于简历/JD/参考要点对回答评分（0–100、准确性/结构/深度/表达、strengths、improvements、next_advice）。
  - 主问题若存在明显空白，考官可追问一次（follow_up_question）；追问回答后进入下一道主问题。
  - 所有主问题完成后自动结束并计算综合分；支持 abandon。
- 数据表：`ai_interview_plans`、`ai_interview_runs`（questions_json / pending_question_json / turns_json / last_evaluation_json），迁移 `0010_ai_interview`。
- `GET /api/ai-interviews/{id}/report` 与 `report.md`：综合分、维度均分、优势、待改进、逐轮问答与 AI 点评。

### 8.5 前端
- `/interview` 新增 AI 面试官入口卡片。
- `/interview/ai`：上传/粘贴简历、简历列表、目标公司/岗位/JD 输入、简历诊断展示、联网搜索与计划预览、开始 AI 面试。
- `/interview/ai/:sessionId`：AI 考场（主问题/追问、上一轮 AI 点评、提交回答）。
- `/interview/ai/:sessionId/report`：AI 复盘报告与 Markdown 导出。
- 无可用 LLM 端点时返回清晰错误提示，不影响原有题库模拟面试。
