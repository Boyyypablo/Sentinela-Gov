const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export const api = {
  dashboard: {
    stats: () => fetchApi<{
      fundos: number;
      coletas: number;
      despesas: number;
      anomalias: number;
      somaDespesas: number;
      ultimaColeta: { executadaEm: string; status: string; registrosProcessados: number } | null;
    }>("/api/dashboard/stats"),
  },
  despesas: {
    resumo: (params?: { fundoId?: string; dataInicio?: string; dataFim?: string }) => {
      const p = params || {};
      const search = new URLSearchParams(
        Object.fromEntries(
          Object.entries(p).filter(([, v]) => v != null && v !== "")
        ) as Record<string, string>
      ).toString();
      return fetchApi<{
        totalRegistros: number;
        somaTotal: number;
        porMes: { mes: string; total: number }[];
      }>(`/api/despesas/resumo${search ? `?${search}` : ""}`);
    },
    list: (params?: { coletaId?: string; limit?: number }) => {
      const p = params || {};
      const entries = Object.entries(p)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [k, String(v)]);
      const search = new URLSearchParams(Object.fromEntries(entries)).toString();
      return fetchApi<{ despesas: DespesaComOrigem[]; total: number }>(
        `/api/despesas${search ? `?${search}` : ""}`
      );
    },
  },
  fundos: {
    list: () => fetchApi<unknown[]>("/api/fundos"),
  },
  coletas: {
    list: (params?: { limit?: number }) => {
      const p = params || {};
      const entries = Object.entries(p).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]);
      const search = new URLSearchParams(Object.fromEntries(entries)).toString();
      return fetchApi<{ coletas: unknown[]; total: number }>(`/api/coletas${search ? `?${search}` : ""}`);
    },
    disparar: () =>
      fetchApi<{
        mensagem: string;
        resultados: Array<{
          tipoFundo: string;
          coletaId: string | null;
          registros: number;
          executadaEm: string | null;
          fundoNome: string;
          erro?: string;
        }>;
      }>("/api/coletas/disparar", { method: "POST" }),
    dispararPeriodo: (params?: {
      anoInicio?: number;
      mesInicio?: number;
      anoFim?: number;
      mesFim?: number;
    }) =>
      fetchApi<{
        mensagem: string;
        periodo: { anoInicio: number; mesInicio: number; anoFim: number; mesFim: number };
        periodos: Array<{
          tipoFundo: string;
          periodo: { ano_inicio: number; mes_inicio: number; ano_fim: number; mes_fim: number };
          resultados: Array<{
            ano: number;
            mes: number;
            coleta_id: string | null;
            registros: number;
            erro?: string;
          }>;
          erro?: string;
        }>;
      }>("/api/coletas/disparar-periodo", {
        method: "POST",
        body: JSON.stringify(params ?? {}),
      }),
  },
  anomalias: {
    list: (params?: { limit?: number }) => {
      const p = params || {};
      const entries = Object.entries(p)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [k, String(v)]);
      const search = new URLSearchParams(Object.fromEntries(entries)).toString();
      return fetchApi<{ anomalias: Anomalia[]; total: number }>(
        `/api/anomalias${search ? `?${search}` : ""}`
      );
    },
  },
};

export interface DespesaComOrigem {
  id: string;
  valor: number | string;
  data: string;
  descricao: string | null;
  codigoEmpenho: string | null;
  metadata: Record<string, unknown>;
  origem: {
    fundoNome: string;
    fundoTipo: string;
    fundoFonteUrl: string | null;
    coletaId: string;
    coletaEm: string;
    coletaStatus: string;
    fonteRegistro: string;
    motivo: string | null;
  };
}

export interface Anomalia {
  id: string;
  tipo: string;
  descricao: string;
  severidade: string;
  createdAt: string;
  coleta?: { fundo?: { nome: string } };
}
