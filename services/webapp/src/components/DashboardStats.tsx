"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function DashboardStats() {
  const [stats, setStats] = useState<{
    fundos: number;
    coletas: number;
    despesas: number;
    anomalias: number;
    somaDespesas: number;
    ultimaColeta: { executadaEm: string; status: string; registrosProcessados: number } | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.dashboard
      .stats()
      .then(setStats)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Carregando...</div>;
  if (error) return <div className="error">Erro: {error}</div>;
  if (!stats) return null;

  return (
    <div className="stats-grid">
      <div className="stat-card">
        <span className="stat-label">Fundos</span>
        <span className="stat-value">{stats.fundos}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Coletas</span>
        <span className="stat-value">{stats.coletas}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Despesas</span>
        <span className="stat-value">{stats.despesas.toLocaleString("pt-BR")}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Total Despesas</span>
        <span className="stat-value">{formatCurrency(Number(stats.somaDespesas))}</span>
      </div>
      <div className="stat-card alert">
        <span className="stat-label">Anomalias</span>
        <span className="stat-value">{stats.anomalias}</span>
      </div>
      {stats.ultimaColeta && (
        <div className="stat-card wide">
          <span className="stat-label">Última Coleta</span>
          <span className="stat-value small">
            {new Date(stats.ultimaColeta.executadaEm).toLocaleString("pt-BR")} -{" "}
            {stats.ultimaColeta.registrosProcessados} registros ({stats.ultimaColeta.status})
          </span>
        </div>
      )}
    </div>
  );
}
