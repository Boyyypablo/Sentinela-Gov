from pathlib import Path

from pydantic_settings import BaseSettings

# Garante carregar .env da pasta services/etl mesmo rodando de outro diretório
_etl_root = Path(__file__).resolve().parent.parent
_env_file = _etl_root / ".env"


class Settings(BaseSettings):
    database_url: str = "postgresql://sentinela:sentinela_secret@localhost:5432/sentinela_gov"
    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/1"
    portal_transparencia_api_url: str = "https://api.portaldatransparencia.gov.br/api-de-dados"
    portal_transparencia_token: str | None = None
    portal_transparencia_csv_url: str = "https://portaldatransparencia.gov.br/download-de-dados"

    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_pass: str | None = None
    alert_email_from: str = "noreply@sentinela.gov.br"
    alert_email_to: str | None = None

    class Config:
        env_file = str(_env_file) if _env_file.exists() else ".env"
        extra = "ignore"


settings = Settings()
