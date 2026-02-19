"use client";

import { useState } from "react";
import { api } from "@/lib/api";

type Resultado = {
  tipoFundo: string;
  coletaId: string | null;
  registros: number;
  executadaEm: string | null;
  fundoNome: string;
  erro?: string;
};

type ResultadoPeriodo = {
  ano: number;
  mes: number;
  coleta_id: string | null;
  registros: number;
  erro?: string;
};

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR");
}

function labelTipo(tipo: string) {
  const map: Record<string, string> = {
    seguranca: "Segurança",
    saude: "Saúde",
    transito: "Trânsito",
  };
  return map[tipo] || tipo;
}

const MESES = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

export function DispararColetas() {
  const [loading, setLoading] = useState(false);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [loadingPeriodo, setLoadingPeriodo] = useState(false);
  const [resultadoPeriodo, setResultadoPeriodo] = useState<{
    periodo: { anoInicio: number; mesInicio: number; anoFim: number; mesFim: number };
    periodos: Array<{
      tipoFundo: string;
      resultados: ResultadoPeriodo[];
      erro?: string;
    }>;
  } | null>(null);
  const [errorPeriodo, setErrorPeriodo] = useState<string | null>(null);

  const now = new Date();
  const [anoInicio, setAnoInicio] = useState(now.getFullYear() - 1);
  const [mesInicio, setMesInicio] = useState(1);
  const [anoFim, setAnoFim] = useState(now.getFullYear());
  const [mesFim, setMesFim] = useState(now.getMonth() + 1);

  async function handleDisparar() {
    setLoading(true);
    setError(null);
    setResultados(null);
    try {
      const res = await api.coletas.disparar();
      setResultados(res.resultados);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao disparar coletas");
    } finally {
      setLoading(false);
    }
  }

  async function handleDispararPeriodo() {
    setLoadingPeriodo(true);
    setErrorPeriodo(null);
    setResultadoPeriodo(null);
    try {
      const res = await api.coletas.dispararPeriodo({
        anoInicio,
        mesInicio,
        anoFim,
        mesFim,
      });
      setResultadoPeriodo({
        periodo: res.periodo,
        periodos: res.periodos,
      });
    } catch (e) {
      setErrorPeriodo(e instanceof Error ? e.message : "Erro ao disparar coletas por período");
    } finally {
      setLoadingPeriodo(false);
    }
  }

  function ultimos12Meses() {
    const fim = new Date();
    const ini = new Date(fim);
    ini.setMonth(ini.getMonth() - 11);
    setAnoInicio(ini.getFullYear());
    setMesInicio(ini.getMonth() + 1);
    setAnoFim(fim.getFullYear());
    setMesFim(fim.getMonth() + 1);
  }

  return (
    <div className="disparar-coletas">
      <h3>Executar coletas</h3>
      <p className="disparar-desc">
        Dispara as três coletas (Segurança, Saúde e Trânsito) no Portal da Transparência e registra cada uma com data e identificação.
      </p>
      <button
        type="button"
        className="btn-disparar"
        onClick={handleDisparar}
        disabled={loading}
      >
        {loading ? "Executando coletas…" : "Executar todas as coletas (mês atual)"}
      </button>

      {error && <div className="disparar-error">{error}</div>}

      {resultados && resultados.length > 0 && (
        <div className="disparar-resultados">
          <h4>Resultado das coletas</h4>
          <table className="resultados-table">
            <thead>
              <tr>
                <th>Fundo</th>
                <th>Tipo</th>
                <th>Data/hora registro</th>
                <th>Registros</th>
                <th>ID da coleta</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map((r, i) => (
                <tr key={r.tipoFundo + String(i)}>
                  <td className="fundo-nome">{r.fundoNome}</td>
                  <td>{labelTipo(r.tipoFundo)}</td>
                  <td>{formatDateTime(r.executadaEm)}</td>
                  <td className="registros">{r.registros}</td>
                  <td className="coleta-id">{r.coletaId || "—"}</td>
                  <td>
                    {r.erro ? (
                      <span className="status-erro" title={r.erro}>
                        {r.erro.length > 80 ? `${r.erro.slice(0, 80)}…` : r.erro}
                      </span>
                    ) : (
                      <span className="status-ok">Concluída</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <hr className="disparar-divider" />

      <h3>Coletar dados reais mês a mês</h3>
      <p className="disparar-desc">
        Gera uma coleta por mês no período informado (usa token do Portal da Transparência quando configurado). Ideal para popular histórico.
      </p>
      <div className="disparar-periodo-campos">
        <label>
          Início
          <input
            type="number"
            min={2010}
            max={2100}
            value={anoInicio}
            onChange={(e) => setAnoInicio(Number(e.target.value))}
          />
          <select
            value={mesInicio}
            onChange={(e) => setMesInicio(Number(e.target.value))}
          >
            {MESES.map((nome, i) => (
              <option key={nome} value={i + 1}>{nome}</option>
            ))}
          </select>
        </label>
        <label>
          Fim
          <input
            type="number"
            min={2010}
            max={2100}
            value={anoFim}
            onChange={(e) => setAnoFim(Number(e.target.value))}
          />
          <select
            value={mesFim}
            onChange={(e) => setMesFim(Number(e.target.value))}
          >
            {MESES.map((nome, i) => (
              <option key={nome} value={i + 1}>{nome}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-disparar btn-periodo-quick"
          onClick={ultimos12Meses}
        >
          Últimos 12 meses
        </button>
      </div>
      <button
        type="button"
        className="btn-disparar"
        onClick={handleDispararPeriodo}
        disabled={loadingPeriodo}
      >
        {loadingPeriodo ? "Coletando mês a mês…" : "Executar coletas por período"}
      </button>

      {errorPeriodo && <div className="disparar-error">{errorPeriodo}</div>}

      {resultadoPeriodo && (
        <div className="disparar-resultados">
          <h4>Resultado por período ({resultadoPeriodo.periodo.anoInicio}/{resultadoPeriodo.periodo.mesInicio} → {resultadoPeriodo.periodo.anoFim}/{resultadoPeriodo.periodo.mesFim})</h4>
          {resultadoPeriodo.periodos.map((p) => (
            <div key={p.tipoFundo} className="periodo-tipo">
              <h5>{labelTipo(p.tipoFundo)}</h5>
              {p.erro ? (
                <p className="status-erro">{p.erro}</p>
              ) : (
                <table className="resultados-table">
                  <thead>
                    <tr>
                      <th>Ano/Mês</th>
                      <th>Registros</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.resultados.map((r, i) => (
                      <tr key={`${r.ano}-${r.mes}-${i}`}>
                        <td>{r.ano}/{String(r.mes).padStart(2, "0")} ({MESES[r.mes - 1]})</td>
                        <td className="registros">{r.registros}</td>
                        <td>
                          {r.erro ? (
                            <span className="status-erro" title={r.erro}>{r.erro.slice(0, 60)}…</span>
                          ) : (
                            <span className="status-ok">OK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
