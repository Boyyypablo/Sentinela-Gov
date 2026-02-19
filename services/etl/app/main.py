from fastapi import FastAPI

app = FastAPI(
    title="Sentinela-Gov ETL",
    description="Motor de coleta e processamento de dados de fundos públicos",
    version="0.1.0",
)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "etl"}


@app.get("/debug")
async def debug():
    """Diagnóstico: confirma se o token do Portal está carregado (sem expor o valor)."""
    from app.config import settings, _env_file
    return {
        "token_configured": bool(settings.portal_transparencia_token),
        "token_length": len(settings.portal_transparencia_token or ""),
        "env_file_used": str(_env_file),
    }


@app.get("/debug/test-api")
async def debug_test_api():
    """
    Testa uma chamada real à API do Portal da Transparência.
    Retorna status HTTP e quantidade de registros (sem expor dados sensíveis).
    Use para saber se a chave está sendo aceita (200) ou rejeitada (401).
    """
    from app.config import settings
    import httpx

    if not settings.portal_transparencia_token:
        return {"ok": False, "status_code": None, "message": "Token não configurado no .env"}

    url = f"{settings.portal_transparencia_api_url.rstrip('/')}/despesas-por-orgao"
    params = {"ano": 2024, "mes": 1, "codigoOrgao": "25000", "pagina": 1}
    headers = {
        "Accept": "application/json",
        "User-Agent": "Sentinela-Gov-ETL/1.0 (dados-abertos)",
        "chave-api-dados": settings.portal_transparencia_token,
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, params=params, headers=headers)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else None

        if resp.status_code != 200:
            msg = {
                401: "Chave inválida ou expirada.",
                403: "Acesso negado (403). Pode ser chave inválida ou bloqueio. Tente gerar uma nova chave no link abaixo.",
            }.get(resp.status_code, f"API retornou {resp.status_code}.")
            return {
                "ok": False,
                "status_code": resp.status_code,
                "message": f"{msg} Gere uma nova em: https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email",
                "record_count": 0,
            }

        # Contar registros (lista direta ou objeto com chave)
        records = []
        if isinstance(data, list):
            records = data
        elif isinstance(data, dict):
            records = data.get("registros") or data.get("data") or data.get("content") or data.get("itens") or data.get("items") or []

        first_keys = list(records[0].keys())[:20] if records else None
        return {
            "ok": True,
            "status_code": 200,
            "record_count": len(records),
            "first_record_keys": first_keys,
        }
    except httpx.TimeoutException:
        return {"ok": False, "status_code": None, "message": "Timeout ao chamar a API do Portal"}
    except Exception as e:
        return {"ok": False, "status_code": None, "message": f"{type(e).__name__}: {str(e)[:200]}"}


@app.get("/")
async def root():
    return {"message": "Sentinela-Gov ETL API"}


def _iterar_meses(ano_inicio: int, mes_inicio: int, ano_fim: int, mes_fim: int):
    """Gera (ano, mes) do início ao fim, inclusive."""
    a, m = ano_inicio, mes_inicio
    while (a, m) <= (ano_fim, mes_fim):
        yield (a, m)
        m += 1
        if m > 12:
            m = 1
            a += 1


@app.post("/coletar/{tipo_fundo}")
async def trigger_coleta(
    tipo_fundo: str,
    ano: int | None = None,
    mes: int | None = None,
):
    """Dispara coleta manual para um mês (em produção usar Celery). Use ano/mes para dados reais mês a mês."""
    from datetime import datetime
    from fastapi import HTTPException
    from app.collectors.portal_transparencia import PortalTransparenciaCollector
    from app.transformers.despesa_transformer import DespesaTransformer
    from app.loaders.postgres_loader import (
        AsyncSessionLocal,
        create_coleta,
        update_coleta_status,
        insert_despesas,
        get_fundo_by_tipo,
        seed_fundos,
    )

    if tipo_fundo not in ("seguranca", "saude", "transito"):
        return {"error": "tipo_fundo inválido"}
    now = datetime.now()
    ano_coleta = ano if ano is not None else now.year
    mes_coleta = mes if mes is not None else now.month
    if not (1 <= mes_coleta <= 12):
        raise HTTPException(status_code=400, detail="mes deve estar entre 1 e 12")

    coleta_id = None
    try:
        async with AsyncSessionLocal() as session:
            fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
            if not fundo_id:
                await seed_fundos(session)
                fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
            if not fundo_id:
                raise HTTPException(status_code=404, detail="Fundo não encontrado")

            coleta_id = await create_coleta(session, fundo_id, "em_execucao")

        collector = PortalTransparenciaCollector()
        raw = await collector.collect(ano=ano_coleta, mes=mes_coleta)
        transformer = DespesaTransformer()
        cleaned = transformer.transform_batch(raw)

        async with AsyncSessionLocal() as session:
            count = await insert_despesas(session, coleta_id, cleaned)
            await update_coleta_status(session, coleta_id, "concluida", count)

        return {
            "coleta_id": str(coleta_id),
            "registros": count,
            "ano": ano_coleta,
            "mes": mes_coleta,
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        from tenacity import RetryError
        tb = traceback.format_exc()
        print(f"ERRO COLETA: {tb}")
        if coleta_id:
            try:
                async with AsyncSessionLocal() as session:
                    msg = f"{type(e).__name__}: {str(e)[:500]}"
                    await update_coleta_status(session, coleta_id, "erro", 0, msg)
            except Exception:
                pass
            return {"coleta_id": str(coleta_id), "registros": 0}
        if isinstance(e, RetryError):
            raise HTTPException(
                status_code=503,
                detail="Portal da Transparência indisponível ou token inválido. Tente sem token (dados demo) ou verifique PORTAL_TRANSPARENCIA_TOKEN.",
            )
        raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {str(e)[:300]}")


@app.post("/coletar/{tipo_fundo}/periodo")
async def trigger_coleta_periodo(
    tipo_fundo: str,
    ano_inicio: int,
    mes_inicio: int,
    ano_fim: int,
    mes_fim: int,
):
    """
    Coleta mês a mês para o período informado. Cria uma coleta por (ano, mês).
    Use para popular dados reais por período (ex.: últimos 12 meses).
    """
    from fastapi import HTTPException
    from app.collectors.portal_transparencia import PortalTransparenciaCollector
    from app.transformers.despesa_transformer import DespesaTransformer
    from app.loaders.postgres_loader import (
        AsyncSessionLocal,
        create_coleta,
        update_coleta_status,
        insert_despesas,
        get_fundo_by_tipo,
        seed_fundos,
    )

    if tipo_fundo not in ("seguranca", "saude", "transito"):
        raise HTTPException(status_code=400, detail="tipo_fundo inválido")
    if not (1 <= mes_inicio <= 12 and 1 <= mes_fim <= 12):
        raise HTTPException(status_code=400, detail="mes_inicio e mes_fim devem estar entre 1 e 12")
    if (ano_inicio, mes_inicio) > (ano_fim, mes_fim):
        raise HTTPException(status_code=400, detail="periodo_inicio deve ser <= periodo_fim")

    resultados: list[dict] = []
    collector = PortalTransparenciaCollector()
    transformer = DespesaTransformer()

    async with AsyncSessionLocal() as session:
        fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
        if not fundo_id:
            await seed_fundos(session)
            fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
        if not fundo_id:
            raise HTTPException(status_code=404, detail="Fundo não encontrado")

    for ano, mes in _iterar_meses(ano_inicio, mes_inicio, ano_fim, mes_fim):
        coleta_id = None
        try:
            async with AsyncSessionLocal() as session:
                fundo_id = await get_fundo_by_tipo(session, tipo_fundo)
                coleta_id = await create_coleta(session, fundo_id, "em_execucao")

            raw = await collector.collect(ano=ano, mes=mes)
            cleaned = transformer.transform_batch(raw)

            async with AsyncSessionLocal() as session:
                count = await insert_despesas(session, coleta_id, cleaned)
                await update_coleta_status(session, coleta_id, "concluida", count)

            resultados.append({
                "ano": ano,
                "mes": mes,
                "coleta_id": str(coleta_id),
                "registros": count,
            })
        except Exception as e:
            import traceback
            print(f"ERRO COLETA {ano}/{mes}: {traceback.format_exc()}")
            if coleta_id:
                try:
                    async with AsyncSessionLocal() as session:
                        await update_coleta_status(
                            session, coleta_id, "erro", 0,
                            f"{type(e).__name__}: {str(e)[:500]}",
                        )
                except Exception:
                    pass
            resultados.append({
                "ano": ano,
                "mes": mes,
                "coleta_id": str(coleta_id) if coleta_id else None,
                "registros": 0,
                "erro": str(e)[:300],
            })

    return {
        "tipo_fundo": tipo_fundo,
        "periodo": {"ano_inicio": ano_inicio, "mes_inicio": mes_inicio, "ano_fim": ano_fim, "mes_fim": mes_fim},
        "resultados": resultados,
    }
