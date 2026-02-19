"""
Loader para inserção de despesas no PostgreSQL.

Usa SQLAlchemy async com asyncpg para performance.
"""

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.config import settings
from app.schemas import DespesaClean


def get_async_engine():
    """Converte URL postgresql:// para postgresql+asyncpg://"""
    url = settings.database_url
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return create_async_engine(url, echo=False)


engine = get_async_engine()
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def insert_despesas(
    session: AsyncSession,
    coleta_id: UUID,
    despesas: list[DespesaClean],
) -> int:
    """
    Insere despesas em lote na tabela despesa.

    Returns:
        Número de registros inseridos.
    """
    import json

    if not despesas:
        return 0

    stmt = text("""
        INSERT INTO despesa (id, coleta_id, valor, data, descricao, codigo_empenho, metadata)
        VALUES (gen_random_uuid(), :coleta_id, :valor, :data, :descricao, :codigo_empenho, :metadata)
    """)
    for d in despesas:
        data_val = d.data
        if isinstance(data_val, str):
            data_val = datetime.strptime(data_val[:10], "%Y-%m-%d").date()
        elif not isinstance(data_val, date):
            data_val = datetime.strptime(str(data_val)[:10], "%Y-%m-%d").date()
        await session.execute(stmt, {
            "coleta_id": str(coleta_id),
            "valor": float(d.valor),
            "data": data_val,
            "descricao": (d.descricao or "")[:10000],
            "codigo_empenho": (d.codigo_empenho or "")[:100],
            "metadata": json.dumps(d.metadata) if d.metadata else "{}",
        })
    await session.commit()
    return len(despesas)


async def create_coleta(session: AsyncSession, fundo_id: UUID, status: str = "em_execucao") -> UUID:
    """Cria registro de coleta e retorna o ID."""
    result = await session.execute(
        text(
            """
        INSERT INTO coleta (id, fundo_id, status, created_at, updated_at)
        VALUES (gen_random_uuid(), :fundo_id, CAST(:status AS "StatusColeta"), NOW(), NOW())
        RETURNING id
        """
        ),
        {"fundo_id": str(fundo_id), "status": status},
    )
    row = result.fetchone()
    await session.commit()
    return UUID(str(row[0]))


async def update_coleta_status(
    session: AsyncSession,
    coleta_id: UUID,
    status: str,
    registros_processados: int = 0,
    erro_mensagem: str | None = None,
) -> None:
    """Atualiza status da coleta."""
    await session.execute(
        text(
            """
        UPDATE coleta
        SET status = CAST(:status AS "StatusColeta"),
            registros_processados = :registros_processados,
            erro_mensagem = :erro_mensagem,
            updated_at = NOW()
        WHERE id = :coleta_id
        """
        ),
        {
            "coleta_id": str(coleta_id),
            "status": status,
            "registros_processados": registros_processados,
            "erro_mensagem": erro_mensagem,
        },
    )
    await session.commit()


async def seed_fundos(session: AsyncSession) -> None:
    """Insere fundos iniciais se a tabela estiver vazia."""
    result = await session.execute(text("SELECT COUNT(*) FROM fundo"))
    if result.scalar() > 0:
        return
    await session.execute(
        text("""
            INSERT INTO fundo (id, tipo, nome, fonte_url, created_at, updated_at)
            VALUES
                (gen_random_uuid(), CAST('seguranca' AS "TipoFundo"), 'Fundo Nacional de Segurança Pública', 'https://portaldatransparencia.gov.br/api-de-dados', NOW(), NOW()),
                (gen_random_uuid(), CAST('saude' AS "TipoFundo"), 'Fundo Nacional de Saúde', 'https://portaldatransparencia.gov.br/api-de-dados', NOW(), NOW()),
                (gen_random_uuid(), CAST('transito' AS "TipoFundo"), 'Fundo Nacional de Segurança e Educação de Trânsito', 'https://portaldatransparencia.gov.br/api-de-dados', NOW(), NOW())
            ON CONFLICT (tipo, nome) DO NOTHING
        """)
    )
    await session.commit()


async def get_fundo_by_tipo(session: AsyncSession, tipo: str) -> UUID | None:
    """Retorna ID do primeiro fundo do tipo."""
    result = await session.execute(
        text('SELECT id FROM fundo WHERE tipo = CAST(:tipo AS "TipoFundo") LIMIT 1'),
        {"tipo": tipo},
    )
    row = result.fetchone()
    return UUID(str(row[0])) if row else None
