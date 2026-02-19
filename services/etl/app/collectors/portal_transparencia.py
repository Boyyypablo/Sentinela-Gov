"""
Coletor de dados do Portal da Transparência do Governo Federal.

Fontes:
- API REST (requer token: https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email)
- Download de CSVs (recomendado para grandes volumes)

Endpoints de despesas disponíveis na API:
- /despesas-documentos
- /despesas-por-orgao
- /despesas-por-funcao
"""

import asyncio
from datetime import datetime
from typing import Any

import httpx
from tenacity import RetryError, retry, stop_after_attempt, wait_exponential

from app.config import settings
from app.collectors.base import BaseCollector


class PortalTransparenciaCollector(BaseCollector):
    def __init__(self):
        self.base_url = settings.portal_transparencia_api_url.rstrip("/")
        self.token = settings.portal_transparencia_token
        self._rate_limit_delay = 1.0  # ~60 req/min seguro

    def get_source_name(self) -> str:
        return "portal_transparencia"

    def _get_headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/json",
            "User-Agent": "Sentinela-Gov-ETL/1.0 (dados-abertos)",
        }
        if self.token:
            headers["chave-api-dados"] = self.token
        return headers

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
    async def _fetch_page(
        self,
        client: httpx.AsyncClient,
        endpoint: str,
        params: dict[str, Any],
        page: int = 1,
    ) -> dict[str, Any]:
        """Busca uma página da API com retry."""
        params["pagina"] = page
        response = await client.get(
            f"{self.base_url}/{endpoint}",
            params=params,
            headers=self._get_headers(),
            timeout=30.0,
        )
        response.raise_for_status()
        return response.json()

    async def collect_despesas_por_orgao(
        self,
        codigo_orgao: str,
        ano: int,
        mes: int | None = None,
        max_pages: int = 10,
    ) -> list[dict[str, Any]]:
        """
        Coleta despesas por órgão do Poder Executivo Federal.

        Args:
            codigo_orgao: Código do órgão (ex: '25000' para Ministério da Justiça)
            ano: Ano da despesa
            mes: Mês opcional
            max_pages: Limite de páginas (evitar sobrecarga)
        """
        if not self.token:
            print("[Portal] Token não configurado; usando dados de demonstração.")
            return await self._collect_from_csv_fallback(ano, mes)

        params: dict[str, Any] = {"ano": ano}
        if mes:
            params["mes"] = mes
        if codigo_orgao:
            params["codigoOrgao"] = codigo_orgao

        all_records: list[dict[str, Any]] = []
        try:
            async with httpx.AsyncClient() as client:
                for page in range(1, max_pages + 1):
                    await asyncio.sleep(self._rate_limit_delay)
                    try:
                        data = await self._fetch_page(
                            client,
                            "despesas-por-orgao",
                            params,
                            page,
                        )
                    except httpx.HTTPStatusError as e:
                        if e.response.status_code == 401:
                            print("[Portal] API retornou 401 (token inválido ou expirado); usando fallback.")
                            return await self._collect_from_csv_fallback(ano, mes)
                        raise

                    # API pode retornar lista direta ou objeto com registros/data/content/itens
                    if isinstance(data, list):
                        records = data
                    else:
                        records = (
                            data.get("registros")
                            or data.get("data")
                            or data.get("content")
                            or data.get("itens")
                            or data.get("items")
                            or []
                        )
                    if not records:
                        break
                    all_records.extend(records)
            return all_records
        except RetryError:
            print("[Portal] Falha após retentativas; usando dados de demonstração.")
            return await self._collect_from_csv_fallback(ano, mes)

    async def _collect_from_csv_fallback(
        self,
        ano: int,
        mes: int | None = None,
    ) -> list[dict[str, Any]]:
        """
        Fallback: retorna registro de demonstração quando API não disponível.
        Para dados reais: configure PORTAL_TRANSPARENCIA_TOKEN no .env
        (obtenha em https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email)
        """
        hoje = datetime.now()
        return [
            {
                "valor": 1.0,
                "data": f"{hoje.year}-{(hoje.month):02d}-01",
                "descricao": "[Demonstração] Configure PORTAL_TRANSPARENCIA_TOKEN no .env para dados reais",
                "codigo_empenho": "DEMO-001",
                "metadata": {"fonte": "fallback", "motivo": "token_nao_configurado"},
            }
        ]

    async def collect(
        self,
        codigo_orgao: str = "25000",
        ano: int | None = None,
        mes: int | None = None,
        **kwargs: Any,
    ) -> list[dict[str, Any]]:
        """
        Coleta despesas do Portal da Transparência.

        Por padrão usa órgão 25000 (Ministério da Justiça) e ano atual.
        """
        ano = ano or datetime.now().year
        return await self.collect_despesas_por_orgao(
            codigo_orgao=codigo_orgao,
            ano=ano,
            mes=mes,
            **kwargs,
        )
