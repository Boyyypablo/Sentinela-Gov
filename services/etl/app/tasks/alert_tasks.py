"""
Celery tasks para processamento de alertas e notificações.
"""

import redis
from app.config import settings
from app.tasks.celery_app import celery_app
from app.services.email_notifier import send_alert_email


@celery_app.task(name="app.tasks.alert_tasks.processar_fila_alertas")
def processar_fila_alertas():
    """
    Processa a fila de alertas no Redis e envia notificações por email.
    """
    r = redis.from_url(settings.redis_url)
    queue_key = "sentinela:alerts"
    sent = 0

    while True:
        raw = r.rpop(queue_key)
        if not raw:
            break

        try:
            payload = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            parts = payload.split("|", 2)
            if len(parts) >= 3:
                coleta_id, tipo, descricao = parts[0], parts[1], parts[2]
                if send_alert_email(coleta_id, tipo, descricao):
                    sent += 1
        except Exception:
            pass

    return {"processados": sent}
