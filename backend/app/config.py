from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.llm.budget import GPT_OSS, QWEN

# Everything that can be a mock. "report" is the report builder.
PARTS = ("orchestrator", "lumi", "rana", "nara", "kavi", "report")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "production"] = "development"
    # "true" for all, "false" for none, or the names from PARTS that stay mocks.
    mock_agents: str = "true"
    demo_mode: bool = False
    allowed_origins: str = "http://localhost:3000"

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    # Only app/repository.py may read this value. tests/test_repository.py checks it.
    supabase_secret_key: SecretStr = SecretStr("")

    groq_api_key: SecretStr = SecretStr("")
    tavily_api_key: SecretStr = SecretStr("")

    text_models: str = f"{QWEN},{GPT_OSS}"
    orchestrator_model: str = QWEN
    lumi_model: str = QWEN
    rana_model: str = QWEN
    nara_model: str = GPT_OSS
    kavi_model: str = GPT_OSS

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def mocked(self) -> frozenset[str]:
        value = self.mock_agents.strip().lower()
        if value in ("true", "false"):
            return frozenset(PARTS if value == "true" else ())
        return frozenset(name.strip() for name in value.split(",") if name.strip())

    def model_for(self, agent: str) -> str:
        return getattr(self, f"{agent}_model")

    def fallback_for(self, agent: str) -> str | None:
        """The other text model. None for Lumi, because no second model reads images."""
        if agent == "lumi":
            return None
        models = [m.strip() for m in self.text_models.split(",") if m.strip()]
        return next((m for m in models if m != self.model_for(agent)), None)

    @model_validator(mode="after")
    def check(self):
        self.supabase_url = self.supabase_url.rstrip("/")
        values = [
            self.supabase_url,
            self.supabase_publishable_key,
            self.supabase_secret_key.get_secret_value(),
        ]
        if any(values) and not all(values):
            raise ValueError("Set all three SUPABASE_ values, or none of them.")
        if self.supabase_url and not self.supabase_url.startswith("https://"):
            raise ValueError("SUPABASE_URL must start with https://.")
        if self.demo_mode and any(values):
            raise ValueError("DEMO_MODE cannot be combined with Supabase.")
        if not self.demo_mode and not any(values):
            raise ValueError("Set the SUPABASE_ values, or DEMO_MODE=true for local use.")
        if not self.mock_agents.strip() or self.mocked - set(PARTS):
            raise ValueError(f"MOCK_AGENTS must be true, false or names from: {', '.join(PARTS)}.")
        if set(PARTS) - {"report"} - self.mocked and not self.groq_api_key.get_secret_value():
            raise ValueError("Real agents need GROQ_API_KEY.")
        if "nara" not in self.mocked and not self.tavily_api_key.get_secret_value():
            raise ValueError("The real Nara needs TAVILY_API_KEY.")
        if self.app_env == "production" and (self.demo_mode or self.mocked):
            raise ValueError("Production cannot run with DEMO_MODE or MOCK_AGENTS.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
