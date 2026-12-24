import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    ai_interviews,
    content,
    curriculum,
    frontier,
    health,
    interviews,
    knowledge,
    labs,
    learning,
    lessons,
    meta,
    resumes,
    spaces,
    tutor,
)
from app.api.routes import settings as settings_routes
from app.core.config import Settings, get_settings
from app.core.logging import setup_logging
from app.db.migrate import run_migrations
from app.db.session import build_engine, build_session_factory
from app.services.content_sync import sync_content
from app.services.frontier import run_frontier_scheduler
from app.services.knowledge import sync_vault
from app.services.rag import reindex_rag


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    settings.ensure_dirs()
    setup_logging(settings)

    engine = build_engine(settings.sqlalchemy_url)
    session_factory = build_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        run_migrations(settings.sqlalchemy_url)
        with session_factory() as session:
            sync_content(session, settings.content_dir)
            reindex_rag(session, settings.content_dir)
            sync_vault(session, settings.vault_dir)
            session.commit()
        scheduler_task: asyncio.Task[None] | None = None
        if settings.frontier_scheduler_enabled:
            scheduler_task = asyncio.create_task(
                run_frontier_scheduler(
                    session_factory,
                    settings.content_dir,
                    interval_seconds=settings.frontier_scheduler_interval_seconds,
                    timeout=settings.frontier_http_timeout_seconds,
                )
            )
        try:
            yield
        finally:
            if scheduler_task is not None:
                scheduler_task.cancel()
                with suppress(asyncio.CancelledError):
                    await scheduler_task
            engine.dispose()

    app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = session_factory

    allowed_origins = [settings.frontend_origin, "http://127.0.0.1:5173"]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router, prefix="/api")
    app.include_router(meta.router, prefix="/api")
    app.include_router(settings_routes.router, prefix="/api")
    app.include_router(content.router, prefix="/api")
    app.include_router(learning.router, prefix="/api")
    app.include_router(labs.router, prefix="/api")
    app.include_router(tutor.router, prefix="/api")
    app.include_router(curriculum.router, prefix="/api")
    app.include_router(lessons.router, prefix="/api")
    app.include_router(spaces.router, prefix="/api")
    app.include_router(knowledge.router, prefix="/api")
    app.include_router(interviews.router, prefix="/api")
    app.include_router(frontier.router, prefix="/api")
    app.include_router(resumes.router, prefix="/api")
    app.include_router(ai_interviews.router, prefix="/api")
    return app


app = create_app()
