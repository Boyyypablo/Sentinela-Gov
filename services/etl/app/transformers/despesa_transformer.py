"""
Transformador e limpeza de dados de despesas.

- Normalização de tipos (valor, data)
- Remoção de duplicatas
- Validação de campos obrigatórios
- Tratamento de valores nulos/inválidos
"""

from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from app.schemas import DespesaClean


class DespesaTransformer:
    @staticmethod
    def _parse_valor(val: Any) -> Decimal | None:
        """Converte valor para Decimal, tratando strings e nulos."""
        if val is None:
            return None
        if isinstance(val, (int, float)):
            return Decimal(str(val))
        if isinstance(val, str):
            cleaned = val.replace(".", "").replace(",", ".")
            try:
                return Decimal(cleaned)
            except (InvalidOperation, ValueError):
                return None
        return None

    @staticmethod
    def _parse_data(val: Any) -> datetime | None:
        """Converte string/data para datetime.date."""
        if val is None:
            return None
        if hasattr(val, "date"):
            return val.date()
        if isinstance(val, str):
            s = val[:10]
            for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
                try:
                    return datetime.strptime(s, fmt).date()
                except ValueError:
                    continue
        return None

    def transform_single(self, raw: dict[str, Any]) -> DespesaClean | None:
        """Transforma um registro bruto em DespesaClean (aceita camelCase da API do Portal)."""
        valor = self._parse_valor(
            raw.get("valor")
            or raw.get("valorLiquidado")
            or raw.get("valorEmpenhado")
            or raw.get("valorPago")
            or raw.get("valorDocumento")
            or 0
        )
        data = self._parse_data(
            raw.get("data")
            or raw.get("dataPagamento")
            or raw.get("dataEmissao")
            or raw.get("dataDocumento")
        )

        if valor is None or valor <= 0 or data is None:
            return None

        descricao = (
            raw.get("descricao")
            or raw.get("historico")
            or raw.get("descricaoEmpenho")
            or raw.get("observacao")
        )
        codigo = (
            raw.get("codigo_empenho")
            or raw.get("codigoDocumento")
            or raw.get("numeroDocumento")
            or raw.get("numeroEmpenho")
        )
        return DespesaClean(
            valor=valor,
            data=data,
            descricao=descricao or None,
            codigo_empenho=codigo or None,
            metadata={
                k: v
                for k, v in raw.items()
                if k not in (
                    "valor", "data", "descricao", "codigo_empenho",
                    "valorLiquidado", "valorEmpenhado", "valorPago", "valorDocumento",
                    "dataPagamento", "dataEmissao", "dataDocumento",
                    "historico", "descricaoEmpenho", "codigoDocumento", "numeroDocumento", "numeroEmpenho", "observacao",
                )
            },
        )

    def transform_batch(self, raw_records: list[dict[str, Any]]) -> list[DespesaClean]:
        """Transforma lote de registros, removendo inválidos."""
        cleaned: list[DespesaClean] = []
        seen_keys: set[tuple] = set()

        for raw in raw_records:
            result = self.transform_single(raw)
            if result:
                dedup_key = (result.data, result.valor, result.codigo_empenho or "")
                if dedup_key not in seen_keys:
                    seen_keys.add(dedup_key)
                    cleaned.append(result)

        return cleaned
