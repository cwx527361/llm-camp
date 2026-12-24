# 017 · Knowledge Vault — Feature Specification

Status: Draft · Milestone: 个人知识 OS P1 · Created: 2026-12-24

## 1. 摘要
建立本地优先的个人知识库 MVP：以 `vault/notes/*.md`（Markdown + YAML frontmatter）为文件真源，
SQLite 作为列表、搜索与链接索引投影；支持笔记新建/编辑/删除、标签、来源引用、`[[wiki link]]` 双向链接与搜索。
它是个人知识沉淀、经验画像、项目关联与 AI 知识助教的共同底座。

## 2. 原则
- **Files-first**：每个笔记是一个可读、可 diff、可由 Git 管理的 Markdown 文件；SQLite 索引可从文件重建。
- **Local-first & privacy**：默认 `vault/notes/` 不提交到公共 Git；数据只在本机。
- **原子化**：一篇笔记围绕一个概念/经验/决策；用 `[[标题]]` 建立连接。
- **可追溯**：记录 `created_at/updated_at` 与可选 `source_refs`（如 `unit:token-01-tokenizer`）。

## 3. 数据模型
- `KnowledgeNote`（SQLite 索引）：`id`、`title`、`content_md`、`tags JSON`、`source_refs JSON`、`created_at`、`updated_at`、`content_hash`。
- `KnowledgeLink`：`id`、`from_note_id`、`to_note_id`（可空，未解析）、`raw_title`。
- 文件：`vault/notes/<id>.md`，frontmatter 字段：`id/title/tags/source_refs/created_at/updated_at`，正文为 Markdown。
- 迁移 `0006_knowledge`；启动时从 `vault/notes/` 同步到 SQLite 并重建链接索引。

## 4. API
- `GET /api/knowledge/notes?q=&tag=`：列表/搜索（标题、正文、标签）；返回摘要、标签、source_refs、更新时间。
- `POST /api/knowledge/notes`：新建 `{title, content_md?, tags?, source_refs?}` → 写文件 + 索引。
- `GET /api/knowledge/notes/{id}`：详情 + `links`（outgoing：raw_title/to_note_id/resolved）+ `backlinks`。
- `PUT /api/knowledge/notes/{id}`：更新标题/正文/标签/source_refs；同步文件并重建反向链接。
- `DELETE /api/knowledge/notes/{id}`：删除文件与索引、重建链接。
- `POST /api/knowledge/reindex`：从文件重新同步索引与链接。

## 5. 链接规则
- 解析正文中的 `[[标题]]` / `[[标题|显示文本]]` / `[[标题#小节]]`，提取目标标题。
- 按 `title.casefold()` 解析到笔记；未匹配保留 `to_note_id=null` 并标记 resolved=false。
- 修改标题后可重新保存/重建链接；自链接允许。

## 6. 前端
- 新增 `/knowledge` 页面与导航「知识库」。
- 三栏/双栏：笔记列表（搜索 + 标签过滤 + 新建）、编辑器（标题、标签、source_refs、正文、保存、删除）、预览与链接（Markdown 预览、反向链接、未解析链接）。
- 空状态引导「原子化 + 双向链接」；刷新后数据持久化。
- 所有异步操作有 loading/error/saving 状态。

## 7. 非目标（本轮）
- 不做块级编辑器、附件上传、PDF 解析、AI 自动摘要/出卡（后续迭代）。
- 不做多用户/云同步；不做图谱可视化（后续）。
- 不提交个人 `vault/notes/` 到公共 GitHub；只提交模板与 `.gitignore`。

## 8. 验收标准
- AC-K01 新建/编辑笔记后，`vault/notes/<id>.md` 与 SQLite 同步，刷新后仍在。
- AC-K02 `[[标题]]` 能解析为出链，目标笔记能显示 backlink；未解析链接被标出。
- AC-K03 搜索 `q` 能按标题/正文/标签匹配；按 tag 过滤可用。
- AC-K04 删除笔记会删除文件、索引与相关链接。
- AC-K05 `POST /api/knowledge/reindex` 能从文件恢复索引。
- AC-K06 不把 `vault/notes/` 纳入公共 Git。
