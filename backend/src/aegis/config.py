from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AEGIS_", env_file=".env", hide_input_in_errors=True
    )
    ui_origin: Literal["http://127.0.0.1:5173", "http://localhost:5173"] = (
        "http://127.0.0.1:5173"
    )
    log_level: Literal["INFO", "WARNING", "ERROR"] = Field(default="INFO")
