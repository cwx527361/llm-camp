from pathlib import Path

from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from alembic import command


def _ensure_tutor_trace_columns(sqlalchemy_url: str) -> None:
    """Add nullable tutor trace columns to databases created before them.

    The columns are optional (reasoning / tool_calls_json) and do not affect
    existing rows. Applying the idempotent ALTER here keeps both fresh installs
    and older local databases working regardless of the current migration head.
    """
    engine = create_engine(sqlalchemy_url, future=True)
    try:
        inspector = inspect(engine)
        if "tutor_messages" not in inspector.get_table_names():
            return
        existing = {column["name"] for column in inspector.get_columns("tutor_messages")}
        statements: list[str] = []
        if "reasoning" not in existing:
            statements.append("ALTER TABLE tutor_messages ADD COLUMN reasoning TEXT")
        if "tool_calls_json" not in existing:
            statements.append("ALTER TABLE tutor_messages ADD COLUMN tool_calls_json JSON")
        if statements:
            with engine.begin() as connection:
                for statement in statements:
                    connection.execute(text(statement))
    finally:
        engine.dispose()


def run_migrations(sqlalchemy_url: str) -> None:
    """Apply all Alembic migrations (idempotent)."""
    backend_dir = Path(__file__).resolve().parents[2]
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("sqlalchemy.url", sqlalchemy_url)
    command.upgrade(cfg, "head")
    _ensure_tutor_trace_columns(sqlalchemy_url)
