from celery import Celery
from app.config import settings

celery_app = Celery(
    "sentinela_etl",
    broker=settings.celery_broker_url,
    backend=settings.redis_url,
    include=["app.tasks.collect_tasks", "app.tasks.alert_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="America/Sao_Paulo",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,
    worker_prefetch_multiplier=1,
)

celery_app.conf.beat_schedule = {
    "coletar-seguranca-diario": {
        "task": "app.tasks.collect_tasks.coletar_fundo",
        "schedule": 86400.0,  # 24h
        "args": ["seguranca"],
    },
    "coletar-saude-diario": {
        "task": "app.tasks.collect_tasks.coletar_fundo",
        "schedule": 86400.0,
        "args": ["saude"],
    },
    "coletar-transito-diario": {
        "task": "app.tasks.collect_tasks.coletar_fundo",
        "schedule": 86400.0,
        "args": ["transito"],
    },
    "processar-alertas": {
        "task": "app.tasks.alert_tasks.processar_fila_alertas",
        "schedule": 60.0,  # a cada minuto
    },
}
