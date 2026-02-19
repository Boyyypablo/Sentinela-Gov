from datetime import date
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field


class DespesaRaw(BaseModel):
    """Schema para despesa bruta vinda do coletor."""

    valor: Decimal | float
    data: str | date
    descricao: str | None = None
    codigo_empenho: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class DespesaClean(BaseModel):
    """Schema para despesa após limpeza e validação."""

    valor: Decimal
    data: date
    descricao: str | None = None
    codigo_empenho: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
