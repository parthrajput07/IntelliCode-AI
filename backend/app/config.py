import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "IntelliCode AI"
    API_V1_STR: str = "/api/v1"
    
    # JWT Auth settings
    SECRET_KEY: str = "super_secret_key_intellicode_ai_2026_dev_mode"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days for convenience
    
    # SQLite Database
    DATABASE_URL: str = "sqlite:///./intellicode.db"
    
    # Qdrant Storage (local path for Option A)
    QDRANT_STORAGE_PATH: str = "./qdrant_data"
    
    # Git Repository Storage
    REPO_STORAGE_PATH: str = "./repositories"
    
    # Ollama Local Service
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    LLM_MODEL: str = "llama3.2"
    EMBEDDING_MODEL: str = "BAAI/bge-m3"  # Will be managed locally by fastembed or ollama
    
    model_config = SettingsConfigDict(case_sensitive=True, env_file=".env")

settings = Settings()

# Ensure local directories exist
os.makedirs(settings.REPO_STORAGE_PATH, exist_ok=True)
os.makedirs(settings.QDRANT_STORAGE_PATH, exist_ok=True)
