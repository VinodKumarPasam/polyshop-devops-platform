import os
from pathlib import Path
from pydantic_settings import BaseSettings

def read_secret_or_env(key: str, default: str = "") -> str:
    """Supports reading secrets from files (key_FILE) for Docker/K8s secret mounts."""
    file_key = f"{key}_FILE"
    file_path = os.getenv(file_key)
    if file_path and Path(file_path).is_file():
        try:
            return Path(file_path).read_text().strip()
        except Exception as e:
            print(f"[Config] Failed to read secret file from {file_path}: {e}")
    return os.getenv(key, default)

class Settings(BaseSettings):
    port: int = int(read_secret_or_env("PORT", "5002"))
    environment: str = read_secret_or_env("ENVIRONMENT", "development")
    log_level: str = read_secret_or_env("LOG_LEVEL", "info")

    mongo_host: str = read_secret_or_env("MONGO_HOST", "localhost")
    mongo_port: int = int(read_secret_or_env("MONGO_PORT", "27017"))
    mongo_user: str = read_secret_or_env("MONGO_USER", "product_user")
    mongo_password: str = read_secret_or_env("MONGO_PASSWORD", "product_secure_pass")
    mongo_db: str = read_secret_or_env("MONGO_DB", "product_db")
    mongo_auth_source: str = read_secret_or_env("MONGO_AUTH_SOURCE", "admin")

    tls_enabled: bool = read_secret_or_env("TLS_ENABLED", "false").lower() == "true"
    tls_cert_path: str = read_secret_or_env("TLS_CERT_PATH", "")
    tls_key_path: str = read_secret_or_env("TLS_KEY_PATH", "")
    ca_cert_path: str = read_secret_or_env("CA_CERT_PATH", "")

    @property
    def mongo_uri(self) -> str:
        if self.mongo_user and self.mongo_password:
            return f"mongodb://{self.mongo_user}:{self.mongo_password}@{self.mongo_host}:{self.mongo_port}/{self.mongo_db}?authSource={self.mongo_auth_source}"
        return f"mongodb://{self.mongo_host}:{self.mongo_port}/{self.mongo_db}"

settings = Settings()
