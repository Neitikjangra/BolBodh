"""Application configuration.

All settings are loaded from environment variables (or a local ``.env`` file).
Nothing here ever hardcodes a secret; missing credentials are surfaced through
the ``missing_credentials`` helper so the application can clearly report what
is not yet configured instead of failing silently.
"""

from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Strongly typed application settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- Application ----------------------------------------------------
    app_name: str = "Hinglish AI Learning Assistant"
    app_version: str = "1.0.0"
    environment: str = "development"
    debug: bool = False
    log_level: str = "INFO"

    # --- Backend / API --------------------------------------------------
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    backend_base_url: str = "http://localhost:8000"
    cors_origins: List[str] = Field(
        default_factory=lambda: ["http://localhost:8501", "http://127.0.0.1:8501"]
    )

    # --- LLM provider ---------------------------------------------------
    model_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    gemini_api_base: str = "https://generativelanguage.googleapis.com/v1beta"
    llm_timeout_seconds: int = 60
    llm_max_output_tokens: int = 1024
    llm_temperature: float = 0.6

    openai_compatible_api_key: str = ""
    openai_compatible_base_url: str = ""
    openai_compatible_model: str = ""

    # --- Fine-tuned model ----------------------------------------------
    use_finetuned_model: bool = False
    finetuned_model_path: str = ""

    # --- Seed mode ------------------------------------------------------
    allow_seed_mode: bool = True

    # --- Database -------------------------------------------------------
    supabase_db_url: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    db_pool_size: int = 5
    db_max_overflow: int = 5
    db_pool_recycle: int = 1800

    # --- Security / limits ---------------------------------------------
    rate_limit_per_minute: int = 30
    max_question_chars: int = 4000
    request_timeout_seconds: int = 90

    # --- Evaluation -----------------------------------------------------
    eval_dataset_path: str = "dataset/test/held_out_test.jsonl"
    eval_results_path: str = "evaluation/results"

    # ------------------------------------------------------------------
    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors(cls, value: object) -> object:
        """Allow CORS origins to be provided as a comma-separated string."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("environment")
    @classmethod
    def _normalise_env(cls, value: str) -> str:
        return value.strip().lower()

    # ------------------------------------------------------------------
    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def database_configured(self) -> bool:
        return bool(self.supabase_db_url.strip())

    @property
    def llm_configured(self) -> bool:
        if self.model_provider == "gemini":
            return bool(self.gemini_api_key.strip())
        if self.model_provider == "openai_compatible":
            return bool(
                self.openai_compatible_api_key.strip()
                and self.openai_compatible_base_url.strip()
                and self.openai_compatible_model.strip()
            )
        return False

    def missing_credentials(self) -> List[str]:
        """Return a list of human-readable missing configuration items."""
        missing: List[str] = []
        if not self.llm_configured:
            if self.model_provider == "gemini":
                missing.append("GEMINI_API_KEY (live LLM answers)")
            else:
                missing.append(
                    "OPENAI_COMPATIBLE_API_KEY / BASE_URL / MODEL (live LLM answers)"
                )
        if not self.database_configured:
            missing.append("SUPABASE_DB_URL (database persistence)")
        return missing


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached singleton of the application settings."""
    return Settings()


settings = get_settings()
