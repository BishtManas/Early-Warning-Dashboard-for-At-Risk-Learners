"""Runtime settings loaded from the environment and the project .env file."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    database_url: str = "mysql+pymysql://ewd:ewd_pass_123@127.0.0.1:3308/early_warning_db"
    secret_key: str = "dev-only-early-warning-dashboard-change-me"
    token_hours: int = 12
    jitsi_domain: str = "meet.jit.si"

    model_config = SettingsConfigDict(
        env_file=(PROJECT_DIR / ".env", BACKEND_DIR / ".env"),
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
