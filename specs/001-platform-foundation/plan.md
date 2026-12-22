# 001 · Implementation Plan

## 技术上下文
- Python 3.11+ / uv / FastAPI / Pydantic v2 / SQLAlchemy 2 / Alembic / pytest / httpx / ruff / mypy
- Node 20+ / pnpm / Vite / React / TypeScript / Tailwind / shadcn/ui / TanStack Query / React Router
- SQLite WAL；FTS5；后续 sqlite-vec
- GitHub Actions；Playwright（后续）

## 目录结构
llm-camp/
├─ .specify/ + specs/          # Spec Kit 工件
├─ .github/workflows/ci.yml    # CI
├─ backend/                    # FastAPI
├─ frontend/                   # React
├─ content/                    # 学习内容（002 起）
├─ labs/                       # 代码实验（004 起）
├─ training/                   # Mac 训练包（005 起）
├─ scripts/                    # validate_content.py 等
├─ docs/                       # architecture.md / adr/
├─ data/                       # 本地数据（gitignore）
├─ Makefile / .env.example / README.md / LICENSE / THIRD_PARTY_NOTICES.md

## 关键决策
- ADR-0001：前后端分离 + 本地 SQLite；v1 不做桌面壳。
- ADR-0002：SQLAlchemy 2 + Alembic；迁移可回滚。
- ADR-0003：Pydantic Settings + `.env`；可变配置存 settings 表。
- ADR-0004：Spec Kit 工件入库；PR 必须链接 spec。
- ADR-0005：无鉴权，只绑 127.0.0.1；多用户不在范围。

## 后端设计
- `app/main.py`：create_app()；lifespan 初始化 DB、日志、迁移检查。
- `app/core/config.py`：Settings（host/port/data_dir/db_url/frontend_origin）。
- `app/api/routes/`：health.py、meta.py、settings.py。
- `app/db/`：session.py、models.py；`alembic/`。
- 中间件：request-id、统一异常 JSON、CORS 白名单。
- 端口 8000；`uvicorn --reload`。

## 前端设计
- `src/routes/`：/（dashboard 占位）、/roadmap、/units、/review、/labs、/tutor、/interview、/settings。
- Shell：侧边导航 + 顶栏 + 主题切换；路由懒加载。
- API client：fetch + TanStack Query；Vite proxy `/api` → 8000。
- 设计 token：字体、色板、间距、圆角；CSS variables 支持深色。

## 测试与 CI
- 后端：pytest + TestClient + 临时 sqlite；health/settings 测试。
- 前端：Vitest + Testing Library；shell 渲染与主题切换。
- CI jobs：backend（ruff, mypy, pytest）、frontend（tsc, eslint, vitest, build）、content（validate）。
- content validate 在 M1 前允许空内容返回 0；M1 起强制。

## 风险与缓解
- uv/pnpm 版本差异 → `make doctor` 检查最低版本。
- SQLite 并发 → WAL + 单写者；训练子进程只写独立 JSONL。
- MPS 兼容 → 由 005 处理；001 不涉训练。
- Spec Kit 命令差异 → 以 `.specify/` 产物为准，不依赖具体 agent 命令。

## 任务映射
见 tasks.md。
