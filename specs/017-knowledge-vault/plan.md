# 017 · Knowledge Vault — Implementation Plan

## 1. 架构

```
vault/notes/<id>.md                    # Markdown + YAML frontmatter（真源）
backend/app/db/models.py               # KnowledgeNote / KnowledgeLink（SQLite 索引）
backend/alembic/versions/0006_knowledge.py
backend/app/services/knowledge.py      # 文件读写、frontmatter、链接解析、同步/重建
backend/app/api/routes/knowledge.py    # /api/knowledge/*
frontend/src/pages/KnowledgePage.tsx   # 列表 / 编辑器 / 预览 / 反向链接
```

## 2. 文件格式

```markdown
---
id: k-8f2c1a9b4d10
title: "Softmax 的数值稳定性"
tags: [attention, softmax]
source_refs: ["unit:attn-01-softmax"]
created_at: "2026-12-24T08:00:00+00:00"
updated_at: "2026-12-24T08:00:00+00:00"
---
正文 Markdown，可包含 [[注意力机制]] 或 [[注意力机制|显示文本]]。
```

- 文件名 `<id>.md`；id 为 `k-` + 12 位十六进制。
- 写文件采用临时文件 + `os.replace` 原子替换。
- 读取文件时若 frontmatter 缺字段，补齐默认值（不修改文件，除非保存）。

## 3. 同步与链接

- 启动 lifespan 调用 `sync_vault(db, vault_dir)`：读取 `vault/notes/*.md`，upsert `KnowledgeNote`，删除磁盘已不存在的索引笔记，再全量重建 `KnowledgeLink`。
- `rebuild_links(db)`：清空 `knowledge_links`，扫描所有笔记正文，解析 `[[title]]`、`[[title|alias]]`、`[[title#section]]`；按 `title.casefold()` 解析到笔记 id，未解析保留 `to_note_id=None`。
- 保存/更新/删除笔记后重建链接，保证反向链接实时。

## 4. API 契约

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/knowledge/notes?q=&tag=` | 列表；q 匹配标题/正文/标签（不区分大小写），tag 精确匹配 |
| POST | `/api/knowledge/notes` | 新建 `{title, content_md?, tags?, source_refs?}` → 201 |
| GET | `/api/knowledge/notes/{id}` | 详情 + outgoing links + backlinks |
| PUT | `/api/knowledge/notes/{id}` | 更新 `{title?, content_md?, tags?, source_refs?}` |
| DELETE | `/api/knowledge/notes/{id}` | 删除文件与索引，返回 `{deleted: true}` |
| POST | `/api/knowledge/reindex` | 从 `vault/notes/` 重建索引，返回 `{notes, links}` |

## 5. 隐私

- `.gitignore` 忽略 `vault/notes/`；仓库只提交 `vault/README.md`。
- 测试使用 `tmp_path/vault`，不接触真实 `vault/`。

## 6. 验证策略

- 后端：文件写入/读取、双向链接、未解析链接、搜索、标签过滤、删除、reindex。
- 前端：列表与搜索、新建、编辑保存、预览、反向链接展示、删除。
- 全量：`make lint && make test && make build`。
