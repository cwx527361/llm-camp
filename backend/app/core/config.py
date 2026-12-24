from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="LLMCAMP_",
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "llm-camp"
    version: str = "0.1.0"
    host: str = "127.0.0.1"
    port: int = 8000
    data_dir: Path = REPO_ROOT / "data"
    content_dir: Path = REPO_ROOT / "content"
    labs_dir: Path = REPO_ROOT / "labs"
    vault_dir: Path = REPO_ROOT / "vault"
    frontier_scheduler_enabled: bool = True
    frontier_scheduler_interval_seconds: int = 60
    frontier_http_timeout_seconds: float = 15.0
    db_url: str | None = None
    frontend_origin: str = "http://localhost:5173"
    llm_base_url: str = "http://localhost:1234/v1"
    llm_model: str = "auto"
    theme: str = "system"
    locale: str = "zh-CN"
    log_level: str = "INFO"

    @property
    def sqlalchemy_url(self) -> str:
        if self.db_url:
            return self.db_url
        return f"sqlite:///{self.data_dir / 'llm-camp.db'}"

    def ensure_dirs(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        (self.data_dir / "logs").mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    return Settings()
