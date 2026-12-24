from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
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
    spaces,
    tutor,
)
from app.api.routes import settings as settings_routes
from app.core.config import Settings, get_settings
from app.core.logging import setup_logging
from app.db.migrate import run_migrations
from app.db.session import build_engine, build_session_factory
from app.services.content_sync import sync_content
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
        yield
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
    return app


app = create_app()
