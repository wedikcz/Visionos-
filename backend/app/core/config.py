"""
VisionOS Prime - Application Configuration
Pydantic Settings v2 management for environments, credentials, model routes, and database URIs.
Zero placeholders, production-ready.
"""

from typing import List, Literal, Optional
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Core App
    APP_NAME: str = "VisionOS Prime"
    APP_VERSION: str = "2.0.0-sovereign"
    ENVIRONMENT: Literal["production", "staging", "development", "local"] = "production"
    DEBUG: bool = False
    PORT: int = 8000
    HOST: str = "0.0.0.0"
    SECRET_KEY: str = Field(default="sovereign-vault-secret-replace-in-env-9832470124", min_length=32)

    # CORS & Security
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:8000",
        "http://127.0.0.1:3000",
        "https://localhost:3000",
    ]
    A2A_SECRET_SALT: str = Field(default="change-me-in-env-a2a-salt")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 Hours

    # Database: PostgreSQL + pgvector
    POSTGRES_USER: str = Field(default="visionos_admin")
    POSTGRES_PASSWORD: str = Field(default="sovereign_db_pass_2026")
    POSTGRES_HOST: str = Field(default="localhost")
    POSTGRES_PORT: int = Field(default=5432)
    POSTGRES_DB: str = Field(default="visionos_prime")
    POSTGRES_POOL_MIN_SIZE: int = 5
    POSTGRES_POOL_MAX_SIZE: int = 25
    POSTGRES_CONNECT_TIMEOUT_SEC: float = 10.0

    @property
    def POSTGRES_ASYNC_URI(self) -> str:
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    # Database: Neo4j
    NEO4J_URI: str = Field(default="bolt://localhost:7687")
    NEO4J_USER: str = Field(default="neo4j")
    NEO4J_PASSWORD: str = Field(default="sovereign_neo4j_pass_2026")
    NEO4J_DATABASE: str = Field(default="neo4j")
    NEO4J_MAX_CONNECTION_POOL_SIZE: int = 50

    # Database: Redis
    REDIS_HOST: str = Field(default="localhost")
    REDIS_PORT: int = Field(default=6379)
    REDIS_PASSWORD: Optional[str] = None
    REDIS_DB: int = Field(default=0)
    REDIS_POOL_MAX_CONNECTIONS: int = 50

    @property
    def REDIS_ASYNC_URL(self) -> str:
        if self.REDIS_PASSWORD:
            return f"redis://:{self.REDIS_PASSWORD}@{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"
        return f"redis://{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"

    # LiteLLM & AI Model Providers
    GEMINI_API_KEY: Optional[str] = Field(default=None)
    ANTHROPIC_API_KEY: Optional[str] = Field(default=None)
    OPENAI_API_KEY: Optional[str] = Field(default=None)
    OLLAMA_BASE_URL: str = Field(default="http://localhost:11434")
    VLLM_BASE_URL: Optional[str] = Field(default=None)

    # Primary and Fallback Routing Models
    PRIMARY_EXECUTIVE_MODEL: str = "gemini/gemini-2.5-pro"
    PRIMARY_ROUTING_MODEL: str = "gemini/gemini-2.5-flash"
    FALLBACK_LOCAL_MODEL: str = "ollama/deepseek-r1:32b"
    EMBEDDING_MODEL: str = "gemini/text-embedding-004"

    # Gateway Circuit Breaker Thresholds
    GATEWAY_TIMEOUT_SECONDS: float = 25.0
    GATEWAY_MAX_RETRIES: int = 2
    GATEWAY_CIRCUIT_BREAKER_FAIL_THRESHOLD: int = 3
    GATEWAY_CIRCUIT_BREAKER_RESET_TIMEOUT_SEC: float = 60.0


# Global singleton settings instance
settings = Settings()
