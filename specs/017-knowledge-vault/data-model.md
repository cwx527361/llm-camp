# 017 · Knowledge Vault — Data Model

## 1. SQLite 表

### knowledge_notes（与 `vault/notes/<id>.md` 一一对应）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | String(64) PK | `k-` + 12 hex |
| title | String(240) | 笔记标题 |
| content_md | Text | Markdown 正文（不含 frontmatter） |
| tags | JSON list[str] | 标签 |
| source_refs | JSON list[str] | 来源引用，如 `unit:token-01-tokenizer` |
| content_hash | String(64) | sha256(title + content + tags + source_refs) 便于判断变更 |
| created_at | DateTime(tz) | 创建时间 |
| updated_at | DateTime(tz) | 更新时间 |

### knowledge_links（派生索引，可重建）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | Integer PK | 自增 |
| from_note_id | String(64) FK knowledge_notes.id ON DELETE CASCADE, index | 源笔记 |
| to_note_id | String(64) nullable, index | 目标笔记 id；未解析为空 |
| raw_title | String(240) | 链接中的原始标题 |

## 2. 链接解析

- 正则：`\[\[([^\[\]]+?)\]\]`
- 目标：首个 `|` 前、去掉 `#` 后的部分；`trim` 后为空则忽略。
- 解析：`title.casefold()` 相等；同一目标只保留一条去重链接。
- 反向链接：`knowledge_links.to_note_id == note.id` 对应的源笔记摘要。

## 3. 前端类型

- `KnowledgeNoteSummary { id, title, tags, source_refs, updated_at, created_at }`
- `KnowledgeNoteDetail extends KnowledgeNoteSummary { content_md, links: KnowledgeOutgoingLink[], backlinks: KnowledgeBacklink[] }`
- `KnowledgeOutgoingLink { raw_title, to_note_id: string | null, resolved: boolean }`
- `KnowledgeBacklink { id, title }`
