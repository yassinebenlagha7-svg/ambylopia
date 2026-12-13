from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables (and ../.env in development)."""

    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")
    database_url: str = "postgresql+psycopg://amblyapp:local@localhost:55439/amblyplay"
    redis_url: str = "redis://localhost:56379/0"
    allowed_origin: str = "http://localhost:8080"
    secure_cookies: bool = False
    session_hours: int = 8
    rate_limit: int = 120
    login_rate_limit: int = 10
    login_user_rate_limit: int = 20
    max_body_bytes: int = 16384
    log_level: str = "INFO"


@lru_cache
def settings() -> Settings:
    return Settings()
