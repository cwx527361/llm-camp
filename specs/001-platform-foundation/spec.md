# 001 · Platform Foundation — Feature Specification

Status: Draft · Milestone: M0 · Created: 2026-12-22

## 1. 摘要
建立 llm-camp 的 monorepo 骨架、开发体验、配置与质量门，使后续所有特性
（内容、学习闭环、实验室、Mac 训练、助教、面试）都在同一套 SDD 流程与 CI 上迭代。

## 2. 目标
- 新开发者在 macOS 上 5 分钟内跑起前后端。
- 所有质量门（lint/type/test/content/build）在 PR 上自动执行。
- 本地优先：仅绑定 127.0.0.1，启动不联网。
- 为后续特性提供稳定的配置、迁移、日志、测试脚手架。

## 3. 非目标
- 不实现具体学习内容/题库/训练逻辑（后续 spec）。
- 不做用户登录与多用户。
- 不做云端部署与同步。
- 不做桌面壳（Electron/Tauri 不在 v1 范围）。

## 4. 用户故事
- US-001 (P0) 作为开发者，我执行 `make setup && make dev` 即可启动前后端。
- US-002 (P0) 作为学习者，我打开 `http://localhost:5173` 能看到应用外壳与导航。
- US-003 (P0) 作为维护者，PR 会自动跑后端/前端/内容校验，失败即阻断。
- US-004 (P0) 作为隐私敏感用户，应用只监听 127.0.0.1，启动期间无外部网络请求。
- US-005 (P1) 作为用户，我能在设置页配置 LM Studio 端点与模型（自动发现）。

## 5. 功能需求
- FR-001 monorepo 结构：`backend/ frontend/ content/ labs/ training/ specs/ scripts/ docs/ data/`。
- FR-002 后端：FastAPI app factory；Pydantic Settings（前缀 `LLMCAMP_`）；结构化日志。
- FR-003 持久化：SQLite（WAL）+ SQLAlchemy 2 + Alembic；自动执行 `upgrade head`；DB 位于 `data/llm-camp.db`。
- FR-004 健康检查：`GET /api/health` 返回 `{status, version, db, time}`。
- FR-005 元信息：`GET /api/meta` 返回应用名、版本、启用的特性开关。
- FR-006 设置：`GET/PUT /api/settings`，持久化 `llm_base_url`、`llm_model`；
  默认 `http://localhost:1234/v1`、`auto`。
- FR-007 前端：Vite + React + TS + Tailwind/shadcn；路由与 Query Client；
  应用外壳（侧边导航、主题切换、占位页）。
- FR-008 开发脚本：`Makefile` 目标 `setup / dev / test / lint / build / clean`。
- FR-009 CI：GitHub Actions，矩阵 `ubuntu-latest` + `macos-latest`；任务 backend / frontend / content。
- FR-010 工程文件：LICENSE(MIT)、THIRD_PARTY_NOTICES.md、.env.example、PR/Issue 模板、.gitignore。
- FR-011 内容校验骨架：`scripts/validate_content.py` 可运行，内容缺失时给出清晰报错。
- FR-012 测试脚手架：pytest（后端 + 临时 DB）、Vitest（前端 smoke）。

## 6. 非功能需求
- NFR-001 macOS 13+（Apple Silicon 为主），同时支持 Linux x86_64。
- NFR-002 `make dev` 冷启动 < 10s（不含首次安装）。
- NFR-003 启动全过程零外网请求；CORS 仅允许本地前端源。
- NFR-004 日志不记录敏感信息；数据目录可通过 `LLMCAMP_DATA_DIR` 覆盖。
- NFR-005 依赖锁定（uv.lock / pnpm-lock.yaml），Node 20+、Python 3.11+。

## 7. 验收标准（Given/When/Then）
- AC-001 Given 已装 Homebrew/uv/pnpm，When 执行 `make setup && make dev`，
  Then 前后端启动并打印访问地址，总耗时 < 5 分钟。
- AC-002 Given 服务已启动，When `curl http://localhost:8000/api/health`，
  Then 返回 200 且 `status=ok, db=ok`。
- AC-003 Given 打开 `http://localhost:5173`，Then 显示应用外壳与 4 个以上导航项，可切换深浅色。
- AC-004 Given 首次启动，Then `data/llm-camp.db` 已创建且 `alembic_version` 存在。
- AC-005 Given 提交 PR，Then CI 在 ubuntu 与 macos 上运行 lint/type/test/content-validate/build，任一失败即红。
- AC-006 Given 启动应用，Then 无任何对外网络请求（日志断言 + 测试）。
- AC-007 Given `make test`，Then 本地依次运行后端测试、前端测试、内容校验，全部通过。
- AC-008 Given 打开设置页，When 输入 LM Studio 地址并保存，Then `PUT /api/settings` 成功且刷新后保留；
  `/v1/models` 不可达时给出友好提示而非崩溃。

## 8. 依赖与假设
- 用户已有 GitHub 账号与（可选）`gh` CLI。
- LM Studio 为可选依赖；不在本特性中强制。
- Spec Kit 初始化在仓库根进行（`.specify/` 入库）。

## 9. 待定
- LM Studio 默认模型选择策略（`auto` = `/v1/models` 第一个对话模型）。
