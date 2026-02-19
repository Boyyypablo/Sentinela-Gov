from abc import ABC, abstractmethod
from typing import Any


class BaseCollector(ABC):
    """Interface base para coletores de dados."""

    @abstractmethod
    async def collect(self, **kwargs) -> list[dict[str, Any]]:
        """Coleta dados da fonte e retorna lista de registros brutos."""
        pass

    @abstractmethod
    def get_source_name(self) -> str:
        """Retorna o nome da fonte de dados."""
        pass
