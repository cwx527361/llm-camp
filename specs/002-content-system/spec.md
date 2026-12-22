# 002 · Content System — Feature Specification

Status: Draft · Milestone: M1 · Created: 2026-12-22 · License: MIT

## 1. 摘要
建立「内容即代码」的深度学习内容系统：三轨（工具线 / 原理线 / 前沿线）单元、六层深度结构、五类题库、2026 前沿雷达、来源与许可追溯，以及 CI 强制的质量校验。

## 2. 目标
- 内容可版本化、可 diff、可校验、可离线渲染。
- 每个核心单元达到「六层深度」标准。
- 题库覆盖概念/计算/代码/口述/追问链。
- 所有外部内容有 source_url 和 license 字段；不整站搬运。
- v1.0 内容目标：90 单元 / 300+ 题 / 30+ labs / 20+ 前沿条目。

## 3. 非目标
- 不做在线内容编辑后台（v1 用编辑器 + git）。
- 不自动抓取/发布外部正文。
- 不做多语言正文（zh-CN 优先，字段预留英文）。

## 4. 用户故事
- US-C01 (P0) 作为学习者，我能在单元页看到「直觉→推导→代码→实验→追问→前沿」六层内容。
- US-C02 (P0) 作为学习者，我能看到每个结论的来源链接与许可。
- US-C03 (P0) 作为维护者，我提交不合格单元时 CI 失败并指出缺哪层/哪题。
- US-C04 (P1) 作为学习者，我能在「前沿雷达」按领域/面试相关度筛选条目，并跳到关联基础单元。
- US-C05 (P1) 作为维护者，我能把 transformers.run / minimind.wiki / MiniMind 章节映射成单元并追踪覆盖度。
- US-C06 (P2) 作为学习者，我能全文搜索任意概念。

## 5. 内容模型

### 5.1 单元：content/units/<track>/<stage>/<slug>.md
front matter：id, slug, track(tool|principle|frontier), stage, order, title, summary,
objectives[], prerequisites[], est_minutes, difficulty(1-5), exam_relevance(1-5),
tags[], source_urls[], attribution, license, version

正文必须含六层（校验强制）：
1. `## 直觉`        问题与动机
2. `## 数学推导`    公式（KaTeX）、符号表、维数追踪
3. `## 最小代码`    可运行片段
4. `## 对照实验`    不这样做会怎样 + 实验命令
5. `## 面试追问`    ≥1 条追问链（问题→要点→参考答案→追问）
6. `## 前沿演进`    最新模型/论文怎么改
7. `## 来源`        URL + 许可

### 5.2 题目：content/questions/<domain>/<id>.json
公共字段：id, unit_id, type(single|multi|cloze|code|oral), stem_md, explanation_md,
difficulty(1-5), bloom(remember|understand|apply|analyze), tags[],
source{kind,url,license}, status(draft|reviewed|verified), version

- single/multi：options[], answer, 可选 shuffle
- cloze：template（{{1}} 占位）, answers[]
- code：lab_id, starter, tests_ref（指向 labs/）
- oral：key_points[], follow_ups[{question, hit_points[], model_answer}],
        rubric{dims[], anchors{1..5}}

### 5.3 前沿条目：content/frontier/*.yaml
id, date, title, source_url, summary(≤100字), why_it_matters,
interview_relevance(1-5), linked_units[], tags[],
status(draft|verified|deprecated), verified_at

### 5.4 来源台账：content/sources.yaml
id, title, url, author, license, license_url, usage(link|summary|quoted|adapted)

## 6. 功能需求
- FR-C01 解析器：读取并校验 Markdown front matter + 六层标题 + 题库 JSON + frontier YAML。
- FR-C02 校验脚本 scripts/validate_content.py（CI 强制）：
  - Pydantic schema 校验
  - 唯一 ID / slug；前置关系无环
  - 每核心单元：六层齐备、≥1 公式、≥1 代码块、≥3 题（含 ≥1 口述追问链）、≥1 source_url
  - 有效正文 ≥1200 字（建议 ≥2000，作 warning）
  - 题目 source.license 非空；第三方引用必须登记在 sources.yaml
  - 交叉引用存在（prerequisites、lab_id、linked_units）
- FR-C03 构建：scripts/build_content.py 生成 content/.index.json（供 DB 同步）。
- FR-C04 覆盖表 docs/content-coverage.md：章节 → 单元映射与完成度。
- FR-C05 同步脚本 scripts/sync_sources.py（可选）：只抓元数据生成候选，不自动写入正文。
- FR-C06 搜索：FTS5 索引标题/正文/题；GET /api/search?q=。
- FR-C07 渲染：Markdown → HTML，支持 KaTeX、代码高亮、提示块、折叠答案。
- FR-C08 单元页展示来源与许可；外链新窗口打开。
- FR-C09 内容版本：带 version；content_hash 变更时提示「内容已更新」。
- FR-C10 许可：仓库 MIT；第三方保留原许可，THIRD_PARTY_NOTICES.md 校验。

## 7. 非功能需求
- NFR-C01 构建 90 单元 + 300 题 < 5s。
- NFR-C02 校验错误定位到文件与行号。
- NFR-C03 单元页渲染首屏 < 300ms（本地）。
- NFR-C04 外部链接不可达不阻断构建（仅 warning）。

## 8. 验收标准
- AC-C01 单元缺六层中任一层 → make validate-content 失败并指出缺失章节。
- AC-C02 题目缺 source_url 或 license → 校验失败。
- AC-C03 前置关系成环 → 校验失败。
- AC-C04 单元页完整渲染公式、代码、折叠答案、来源列表。
- AC-C05 前沿条目可按 interview_relevance 排序并跳转 linked_units。
- AC-C06 v1.0 清点达到 90/300/30/20。
