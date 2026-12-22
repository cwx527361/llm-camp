from pathlib import Path

from alembic.config import Config

from alembic import command


def run_migrations(sqlalchemy_url: str) -> None:
    """Apply all Alembic migrations (idempotent)."""
    backend_dir = Path(__file__).resolve().parents[2]
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("sqlalchemy.url", sqlalchemy_url)
    command.upgrade(cfg, "head")
