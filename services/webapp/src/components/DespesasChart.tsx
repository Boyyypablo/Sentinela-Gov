"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { api } from "@/lib/api";

export function DespesasChart() {
  const [data, setData] = useState<{ mes: string; total: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.despesas
      .resumo()
      .then((r) =>
        setData(
          r.porMes.map((d) => ({
            mes: d.mes,
            total: Math.round(d.total),
          }))
        )
      )
      .catch(() => setData([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="chart-loading">Carregando gráfico...</div>;
  if (data.length === 0) return <div className="chart-empty">Sem dados de despesas</div>;

  return (
    <div className="chart-container">
      <h3>Despesas por Mês</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="mes" />
          <YAxis tickFormatter={(v) => `R$ ${(v / 1e6).toFixed(1)}M`} />
          <Tooltip
            formatter={(value: number) => [
              new Intl.NumberFormat("pt-BR", {
                style: "currency",
                currency: "BRL",
              }).format(value),
              "Total",
            ]}
            labelFormatter={(label) => `Mês: ${label}`}
          />
          <Bar dataKey="total" fill="var(--accent)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
