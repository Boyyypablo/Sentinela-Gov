"""
Celery tasks para coleta, transformação, carga e detecção de anomalias.
"""

import asyncio
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.config import settings
from app.collectors.portal_transparencia import PortalTransparenciaCollector
from app.transformers.despesa_transformer import DespesaTransformer
from app.detectors.anomaly import AnomalyDetector
from app.tasks.celery_app import celery_app


def get_async_engine():
    url = settings.database_url
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return create_async_engine(url, echo=False)


engine = get_async_engine()
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


def _run_async(coro):
    """Helper para executar async no contexto síncrono do Celery."""
    return asyncio.run(coro)


@celery_app.task(bind=True, name="app.tasks.collect_tasks.coletar_fundo")
def coletar_fundo(self, tipo_fundo: str):
    """
    Task que executa o pipeline completo: coletar -> transformar -> carregar -> detectar anomalias.
    """
    return _run_async(_coletar_fundo_async(tipo_fundo))


async def _coletar_fundo_async(tipo_fundo: str) -> dict:
    from app.loaders.postgres_loader import (
        create_coleta,
        update_coleta_status,
        insert_despesas,
        get_fundo_by_tipo,
    )

    if tipo_fundo not in ("seguranca", "saude", "transito"):
        return {"error": "tipo_fundo inválido"}

    async with AsyncSessionLocal() as session:
        fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
        if not fundo_id:
            return {"error": "Fundo não encontrado"}

        coleta_id = await create_coleta(session, fundo_id, "em_execucao")

    try:
        collector = PortalTransparenciaCollector()
        raw = await collector.collect()
        transformer = DespesaTransformer()
        cleaned = transformer.transform_batch(raw)

        async with AsyncSessionLocal() as session:
            count = await insert_despesas(session, coleta_id, cleaned)
            await update_coleta_status(session, coleta_id, "concluida", count)

        detector = AnomalyDetector()
        anomalies = detector.run_all(cleaned)

        if anomalies:
            await _save_anomalias_and_enqueue_alerts(coleta_id, anomalies)

        return {
            "coleta_id": str(coleta_id),
            "registros": count,
            "anomalias": len(anomalias),
        }
    except Exception as e:
        async with AsyncSessionLocal() as session:
            await update_coleta_status(
                session, coleta_id, "erro", 0, str(e)
            )
        raise


async def _save_anomalias_and_enqueue_alerts(coleta_id: UUID, anomalies: list[dict]) -> None:
    """Salva anomalias no banco e enfileira alertas no Redis."""
    import json

    async with AsyncSessionLocal() as session:
        for a in anomalies:
            await session.execute(
                text("""
                    INSERT INTO anomalia (coleta_id, tipo, descricao, detalhes, severidade)
                    VALUES (:coleta_id, :tipo::tipo_anomalia, :descricao, :detalhes::jsonb, :severidade)
                """),
                {
                    "coleta_id": str(coleta_id),
                    "tipo": a["tipo"],
                    "descricao": a["descricao"],
                    "detalhes": json.dumps(a["detalhes"]),
                    "severidade": a.get("severidade", "media"),
                },
            )
        await session.commit()

    for a in anomalies:
        if a.get("severidade") in ("alta", "media"):
            enqueue_alert.delay(str(coleta_id), a["tipo"], a["descricao"])


@celery_app.task(name="app.tasks.collect_tasks.enqueue_alert")
def enqueue_alert(coleta_id: str, tipo: str, descricao: str):
    """Enfileira alerta para notificação (email, etc)."""
    import redis
    r = redis.from_url(settings.redis_url)
    r.lpush(
        "sentinela:alerts",
        f"{coleta_id}|{tipo}|{descricao}",
    )
    return {"queued": True}
