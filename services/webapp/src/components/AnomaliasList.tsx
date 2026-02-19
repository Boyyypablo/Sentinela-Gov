"use client";

import { useEffect, useState } from "react";
import { api, type Anomalia } from "@/lib/api";

export function AnomaliasList() {
  const [data, setData] = useState<{ anomalias: Anomalia[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.anomalias
      .list({ limit: 10 })
      .then(setData)
      .catch(() => setData({ anomalias: [], total: 0 }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Carregando...</div>;
  if (!data || data.anomalias.length === 0) {
    return (
      <div className="anomalias-empty">
        <p>Nenhuma anomalia detectada</p>
      </div>
    );
  }

  return (
    <div className="anomalias-list">
      <h3>Alertas Recentes ({data.total})</h3>
      <ul>
        {data.anomalias.map((a) => (
          <li key={a.id} className={`anomalia-item severidade-${a.severidade}`}>
            <span className="anomalia-tipo">{a.tipo}</span>
            <span className="anomalia-desc">{a.descricao}</span>
            <span className="anomalia-meta">
              {a.coleta?.fundo?.nome && `${a.coleta.fundo.nome} • `}
              {new Date(a.createdAt).toLocaleString("pt-BR")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
