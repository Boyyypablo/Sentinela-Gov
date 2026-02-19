"""
Detector de anomalias em dados de despesas.

Regras implementadas:
1. Gasto acima de threshold (X% da média histórica)
2. Inconsistência de dados (campos nulos, formatos inválidos)
3. Variação abrupta (aumento > Y% em relação ao mês anterior)
4. Duplicidade (mesmo empenho em múltiplas coletas)
"""

from collections import defaultdict
from decimal import Decimal
from typing import Any

from app.schemas import DespesaClean


class AnomalyDetector:
    def __init__(
        self,
        threshold_percent: float = 200.0,
        variacao_abrupta_percent: float = 50.0,
    ):
        self.threshold_percent = threshold_percent
        self.variacao_abrupta_percent = variacao_abrupta_percent

    def detect_inconsistencies(self, despesas: list[DespesaClean]) -> list[dict[str, Any]]:
        """Detecta inconsistências (campos obrigatórios nulos, valores inválidos)."""
        anomalies = []
        for i, d in enumerate(despesas):
            if d.valor <= 0:
                anomalies.append({
                    "tipo": "inconsistencia",
                    "descricao": f"Valor inválido: {d.valor}",
                    "detalhes": {"index": i, "valor": str(d.valor)},
                    "severidade": "alta",
                })
            if not d.descricao and not d.metadata:
                anomalies.append({
                    "tipo": "inconsistencia",
                    "descricao": "Despesa sem descrição nem metadata",
                    "detalhes": {"index": i, "data": str(d.data)},
                    "severidade": "baixa",
                })
        return anomalies

    def detect_duplicates(self, despesas: list[DespesaClean]) -> list[dict[str, Any]]:
        """Detecta duplicatas por (data, valor, codigo_empenho)."""
        seen: dict[tuple, list[int]] = defaultdict(list)
        for i, d in enumerate(despesas):
            key = (d.data, d.valor, d.codigo_empenho or "")
            seen[key].append(i)

        anomalies = []
        for key, indices in seen.items():
            if len(indices) > 1:
                anomalies.append({
                    "tipo": "duplicidade",
                    "descricao": f"Duplicata detectada: {len(indices)} registros idênticos",
                    "detalhes": {"indices": indices, "chave": str(key)},
                    "severidade": "media",
                })
        return anomalies

    def detect_gasto_suspeito(
        self,
        despesas: list[DespesaClean],
        media_historica: Decimal | None = None,
    ) -> list[dict[str, Any]]:
        """Detecta gastos acima do threshold em relação à média."""
        if not despesas:
            return []

        if media_historica is None:
            valores = [d.valor for d in despesas]
            media_historica = sum(valores, Decimal(0)) / len(valores) if valores else Decimal(0)

        if media_historica <= 0:
            return []

        threshold = media_historica * (Decimal(str(self.threshold_percent)) / 100)
        anomalies = []
        for i, d in enumerate(despesas):
            if d.valor > threshold:
                anomalies.append({
                    "tipo": "gasto_suspeito",
                    "descricao": f"Gasto {d.valor} acima do threshold ({threshold})",
                    "detalhes": {
                        "index": i,
                        "valor": str(d.valor),
                        "media": str(media_historica),
                        "threshold_percent": self.threshold_percent,
                    },
                    "severidade": "alta",
                })
        return anomalies

    def detect_variacao_abrupta(
        self,
        despesas_atuais: list[DespesaClean],
        total_mes_anterior: Decimal,
    ) -> list[dict[str, Any]]:
        """Detecta variação abrupta em relação ao mês anterior."""
        if total_mes_anterior <= 0:
            return []

        total_atual = sum((d.valor for d in despesas_atuais), Decimal(0))
        variacao = ((total_atual - total_mes_anterior) / total_mes_anterior) * 100

        if abs(float(variacao)) >= self.variacao_abrupta_percent:
            return [{
                "tipo": "variacao_abrupta",
                "descricao": f"Variação de {variacao:.1f}% em relação ao mês anterior",
                "detalhes": {
                    "total_atual": str(total_atual),
                    "total_anterior": str(total_mes_anterior),
                    "variacao_percent": float(variacao),
                },
                "severidade": "media",
            }]
        return []

    def run_all(
        self,
        despesas: list[DespesaClean],
        media_historica: Decimal | None = None,
        total_mes_anterior: Decimal | None = None,
    ) -> list[dict[str, Any]]:
        """Executa todas as regras de detecção."""
        anomalies = []
        anomalies.extend(self.detect_inconsistencies(despesas))
        anomalies.extend(self.detect_duplicates(despesas))
        anomalies.extend(self.detect_gasto_suspeito(despesas, media_historica))
        if total_mes_anterior is not None:
            anomalies.extend(self.detect_variacao_abrupta(despesas, total_mes_anterior))
        return anomalies
