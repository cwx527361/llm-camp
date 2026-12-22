SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help setup doctor dev dev-backend dev-frontend test test-backend lint lint-backend validate-content build clean

help:
	@echo "llm-camp — make targets"
	@echo "  setup            安装后端依赖 (uv sync)；frontend 存在时安装前端依赖"
	@echo "  doctor           检查本机工具与端口"
	@echo "  dev              启动后端 8000，前端 5173"
	@echo "  test             后端测试 + 内容校验 + 前端测试"
	@echo "  lint             ruff + mypy + eslint"
	@echo "  build            构建前端"
	@echo "  clean            清理缓存与构建产物"

setup:
	cd backend && uv sync
	@if [ -d frontend ]; then cd frontend && pnpm install; else echo "[skip] frontend/ 尚未创建"; fi
	@test -f .env || cp .env.example .env
	@echo "✅ setup 完成，运行: make dev"

doctor:
	@echo "== versions =="; uv --version || true; node --version || true; pnpm --version || true
	@echo "== LM Studio (1234) =="; curl -s -m 2 http://localhost:1234/v1/models >/dev/null && echo "LM Studio: up" || echo "LM Studio: not running (可选)"
	@echo "== ports =="; lsof -iTCP:8000 -sTCP:LISTEN -n -P || true; lsof -iTCP:5173 -sTCP:LISTEN -n -P || true

dev:
	$(MAKE) -j2 dev-backend dev-frontend

dev-backend:
	cd backend && uv run python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

dev-frontend:
	@if [ -d frontend ]; then cd frontend && pnpm dev; else echo "[skip] frontend/ 尚未创建"; fi

test: test-backend validate-content
	@if [ -d frontend ]; then cd frontend && pnpm test -- --run; fi

test-backend:
	cd backend && uv run pytest -q

lint: lint-backend
	@if [ -d frontend ]; then cd frontend && pnpm lint; fi

lint-backend:
	cd backend && uv run ruff check . && uv run mypy app

validate-content:
	cd backend && uv run python ../scripts/validate_content.py

build:
	@if [ -d frontend ]; then cd frontend && pnpm build; else echo "[skip] frontend/ 尚未创建"; fi

clean:
	rm -rf backend/.pytest_cache backend/.ruff_cache backend/.mypy_cache
	@if [ -d frontend ]; then rm -rf frontend/dist frontend/.vite; fi
