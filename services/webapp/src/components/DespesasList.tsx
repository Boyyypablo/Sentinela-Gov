"use client";

import { useEffect, useState } from "react";
import { api, type DespesaComOrigem } from "@/lib/api";

function formatCurrency(value: number | string) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("pt-BR");
}

function formatDateTime(dateStr: string) {
  return new Date(dateStr).toLocaleString("pt-BR");
}

export function DespesasList() {
  const [data, setData] = useState<{ despesas: DespesaComOrigem[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.despesas
      .list({ limit: 50 })
      .then((r) => setData(r as { despesas: DespesaComOrigem[]; total: number }))
      .catch(() => setData({ despesas: [], total: 0 }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Carregando despesas...</div>;
  if (!data || data.despesas.length === 0) {
    return (
      <div className="despesas-empty">
        <p>Nenhuma despesa registrada. Execute uma coleta no ETL (POST /coletar/seguranca, saude ou transito).</p>
      </div>
    );
  }

  return (
    <div className="despesas-list">
      <h3>Últimas despesas ({data.total} no total)</h3>
      <p className="despesas-subtitle">Cada registro mostra valor, data e de onde veio (fundo, coleta e fonte).</p>
      <div className="despesas-table-wrap">
        <table className="despesas-table">
          <thead>
            <tr>
              <th>Valor</th>
              <th>Data</th>
              <th>Descrição</th>
              <th>Origem (Fundo)</th>
              <th>Coleta em</th>
              <th>Fonte do registro</th>
            </tr>
          </thead>
          <tbody>
            {data.despesas.map((d) => (
              <tr key={d.id}>
                <td className="valor">{formatCurrency(d.valor)}</td>
                <td>{formatDate(d.data)}</td>
                <td className="descricao">{d.descricao || "—"}</td>
                <td>
                  <span className="fundo-nome">{d.origem.fundoNome}</span>
                  <span className="fundo-tipo">({d.origem.fundoTipo})</span>
                </td>
                <td>{formatDateTime(d.origem.coletaEm)}</td>
                <td>
                  <span className="fonte">{d.origem.fonteRegistro}</span>
                  {d.origem.motivo && (
                    <span className="motivo" title={d.origem.motivo}> • {d.origem.motivo}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
