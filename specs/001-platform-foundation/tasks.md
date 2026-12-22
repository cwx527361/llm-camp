# 001 · Tasks

| ID | 任务 | 验收 | 依赖 |
|---|---|---|---|
| T001 | 初始化仓库：git、`.gitignore`、`LICENSE`(MIT)、`THIRD_PARTY_NOTICES.md`、README 骨架 | AC-001 | — |
| T002 | 后端脚手架：FastAPI app factory、Settings、日志、`/api/health` | AC-002 | T001 |
| T003 | DB：SQLAlchemy + Alembic 基线 + `settings` 表 + 启动自动迁移 | AC-004 | T002 |
| T004 | 前端脚手架：Vite React TS、Tailwind、路由、Query Client、Shell | AC-003 | T001 |
| T005 | `Makefile`：setup/dev/test/lint/build/clean + `make doctor` | AC-001/007 | T002,T004 |
| T006 | CI workflow + PR/Issue 模板 | AC-005 | T002,T004 |
| T007 | `scripts/validate_content.py` 骨架 | AC-005 | T001 |
| T008 | 设置 API + 设置页（LM Studio 地址/模型，模型自动发现） | AC-008 | T003,T004 |
| T009 | 测试：后端 health/settings；前端 shell/主题 | AC-002/003 | T002,T004 |
| T010 | 隐私检查：绑定 127.0.0.1、CORS 白名单、启动零外网测试 | AC-006 | T002 |
