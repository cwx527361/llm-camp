# 个人知识 Vault

这里是本机个人知识库的 **文件真源**：

- `vault/notes/<id>.md`：原子笔记（Markdown + YAML frontmatter），由 `/knowledge` 页面创建和编辑
- Markdown 正文里的 `[[标题]]` / `[[标题|别名]]` / `[[标题#小节]]` 会解析为双向链接
- SQLite 只保存可重建的列表/搜索/链接索引；`POST /api/knowledge/reindex` 可从文件恢复索引

## 隐私说明

`vault/notes/` 与 `vault/experience/` 默认被 `.gitignore` 忽略，不会随公共仓库提交。
如需自动备份，请使用私有仓库、加密备份或单独的本地同步方案；不要直接把个人笔记提交到公开仓库。

## 文件格式

```markdown
---
id: k-xxxxxxxxxxxx
title: "笔记标题"
tags: [knowledge-engineering, agent]
source_refs: ["unit:token-01-tokenizer"]
created_at: "2026-12-24T08:00:00+00:00"
updated_at: "2026-12-24T08:00:00+00:00"
---
正文 Markdown，可包含 [[另一篇笔记]]。
```
