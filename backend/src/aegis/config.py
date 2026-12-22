from pathlib import Path
from typing import Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PrivateAttr,
    SecretStr,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

LOCAL = Path(".aegis")


class Database(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    host: str = Field(default="127.0.0.1", pattern=r"^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$")
    port: int = Field(default=55432, ge=1, le=65535)
    name: str = Field(default="aegis_dev", pattern=r"^[a-z][a-z0-9_]{0,62}$")
    password: SecretStr = Field(min_length=16)
    timeout: int = Field(default=2, ge=2, le=10)
    pool_size: int = Field(default=4, ge=1, le=20)
    tls: Literal["disable", "verify-full"] = "disable"

    @model_validator(mode="after")
    def local_only(self) -> Self:
        if self.host not in {"localhost", "127.0.0.1"} and self.tls != "verify-full":
            raise ValueError("remote databases require verified TLS")
        return self


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AEGIS_",
        env_file=".env",
        env_nested_delimiter="__",
        hide_input_in_errors=True,
    )
    ai_enabled: bool = True
    ai_provider: Literal["ollama"] = "ollama"
    ai_base_url: Literal["http://127.0.0.1:11435", "http://127.0.0.1:11434"] = (
        "http://127.0.0.1:11435"
    )
    ai_default_model: Literal["qwen2.5:0.5b"] = "qwen2.5:0.5b"
    ai_connect_timeout: float = Field(default=2, gt=0, le=5)
    ai_request_timeout: float = Field(default=90, gt=0, le=120)
    ai_max_input_length: int = Field(default=512, ge=1, le=1024)
    ai_max_output_tokens: int = Field(default=96, ge=1, le=256)
    ai_max_concurrent_requests: int = Field(default=1, ge=1, le=2)
    ai_context_length: int = Field(default=2048, ge=1024, le=4096)
    ai_model_keep_alive: int = Field(default=60, ge=0, le=300)
    ai_local_only: bool = True

    ui_origin: str = Field(
        default="http://127.0.0.1:5173",
        pattern=r"^https?://(127\.0\.0\.1|localhost)(:517[34])?$",
    )
    idle_seconds: int = Field(default=1800, ge=120, le=86400)
    absolute_seconds: int = Field(default=28800, ge=120, le=604800)

    @property
    def secure_cookie(self) -> bool:
        return self.ui_origin.startswith("https://")

    log_level: Literal["INFO", "WARNING", "ERROR"] = Field(default="INFO")
    environment: Literal["development", "test", "production"] = "development"
    db: Database | None = None
    _managed: bool = PrivateAttr(default=False)

    @property
    def managed(self) -> bool:
        return self.environment == "development" and (self._managed or self.db is None)

    @model_validator(mode="after")
    def configure(self) -> Self:
        if not self.ai_local_only:
            raise ValueError("Local inference only")
        if self.idle_seconds > self.absolute_seconds:
            raise ValueError("Idle timeout exceeds session lifetime")
        if self.environment == "production" and not self.secure_cookie:
            raise ValueError("HTTPS origin required")
        if self.environment == "production" and (
            not self.db or self.db.tls != "verify-full"
        ):
            raise ValueError(
                "production requires explicit verified database configuration"
            )
        if (
            self.environment == "development"
            and self.db is None
            and (LOCAL / "runtime").is_file()
        ):
            self._managed = True
            self.db = Database(
                password=SecretStr((LOCAL / "runtime").read_text().strip())
            )
        return self
