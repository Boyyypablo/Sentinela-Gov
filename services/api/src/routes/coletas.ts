import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { config } from "../config";
import { optionalAuth } from "../middleware/auth";
import { StatusColeta } from "@prisma/client";

const router = Router();
const TIPOS_FUNDO = ["seguranca", "saude", "transito"] as const;

/** Dispara todas as coletas (seguranca, saude, transito) no ETL e retorna cada coleta com id e data */
router.post("/disparar", optionalAuth, async (req: Request, res: Response) => {
  const baseUrl = config.etl.url.replace(/\/$/, "");
  const resultados: Array<{
    tipoFundo: string;
    coletaId: string | null;
    registros: number;
    executadaEm: string | null;
    fundoNome: string;
    erro?: string;
  }> = [];

  for (const tipo of TIPOS_FUNDO) {
    try {
      const r = await fetch(`${baseUrl}/coletar/${tipo}`, { method: "POST" });
      const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) {
        resultados.push({
          tipoFundo: tipo,
          coletaId: null,
          registros: 0,
          executadaEm: null,
          fundoNome: tipo,
          erro: (body.detail ?? body.error ?? `HTTP ${r.status}`) as string,
        });
        continue;
      }
      const coletaId = (body.coleta_id ?? body.coletaId ?? null) as string | null;
      const registros = typeof body.registros === "number" ? body.registros : 0;
      let executadaEm: string | null = null;
      let fundoNome: string = tipo;

      if (coletaId) {
        const coleta = await prisma.coleta.findUnique({
          where: { id: coletaId },
          include: { fundo: { select: { nome: true } } },
        });
        if (coleta) {
          executadaEm = coleta.executadaEm.toISOString();
          fundoNome = coleta.fundo.nome;
        }
      }
      resultados.push({
        tipoFundo: tipo,
        coletaId,
        registros,
        executadaEm,
        fundoNome,
      });
    } catch (e) {
      resultados.push({
        tipoFundo: tipo,
        coletaId: null,
        registros: 0,
        executadaEm: null,
        fundoNome: tipo,
        erro: e instanceof Error ? e.message : "Erro ao chamar ETL",
      });
    }
  }

  return res.json({
    mensagem: "Coletas disparadas. Confira cada item abaixo.",
    resultados,
  });
});

/** Coleta dados reais mês a mês para um período (chama ETL /coletar/{tipo}/periodo para cada tipo) */
router.post("/disparar-periodo", optionalAuth, async (req: Request, res: Response) => {
  const baseUrl = config.etl.url.replace(/\/$/, "");
  const { anoInicio, mesInicio, anoFim, mesFim } = req.body as {
    anoInicio?: number;
    mesInicio?: number;
    anoFim?: number;
    mesFim?: number;
  };
  const now = new Date();
  const anoAtual = now.getFullYear();
  const mesAtual = now.getMonth() + 1;
  const ano_inicio = anoInicio ?? anoAtual;
  const mes_inicio = mesInicio ?? 1;
  const ano_fim = anoFim ?? anoAtual;
  const mes_fim = mesFim ?? mesAtual;

  const periodos: Array<{
    tipoFundo: string;
    periodo: { ano_inicio: number; mes_inicio: number; ano_fim: number; mes_fim: number };
    resultados: Array<{ ano: number; mes: number; coleta_id: string | null; registros: number; erro?: string }>;
    erro?: string;
  }> = [];

  for (const tipo of TIPOS_FUNDO) {
    try {
      const url = `${baseUrl}/coletar/${tipo}/periodo?ano_inicio=${ano_inicio}&mes_inicio=${mes_inicio}&ano_fim=${ano_fim}&mes_fim=${mes_fim}`;
      const r = await fetch(url, { method: "POST" });
      const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) {
        periodos.push({
          tipoFundo: tipo,
          periodo: { ano_inicio, mes_inicio, ano_fim, mes_fim },
          resultados: [],
          erro: (body.detail as string) ?? `HTTP ${r.status}`,
        });
        continue;
      }
      periodos.push({
        tipoFundo: tipo,
        periodo: (body.periodo as typeof periodos[0]["periodo"]) ?? { ano_inicio, mes_inicio, ano_fim, mes_fim },
        resultados: (body.resultados as typeof periodos[0]["resultados"]) ?? [],
      });
    } catch (e) {
      periodos.push({
        tipoFundo: tipo,
        periodo: { ano_inicio, mes_inicio, ano_fim, mes_fim },
        resultados: [],
        erro: e instanceof Error ? e.message : "Erro ao chamar ETL",
      });
    }
  }

  return res.json({
    mensagem: "Coletas por período disparadas. Uma coleta por mês para cada fundo.",
    periodo: { anoInicio: ano_inicio, mesInicio: mes_inicio, anoFim: ano_fim, mesFim: mes_fim },
    periodos,
  });
});

router.get("/", optionalAuth, async (req: Request, res: Response) => {
  const { fundoId, status, limit = "50", offset = "0" } = req.query;
  const where: Record<string, unknown> = {};
  if (fundoId && typeof fundoId === "string") where.fundoId = fundoId;
  if (status && typeof status === "string") where.status = status as StatusColeta;

  const [coletas, total] = await Promise.all([
    prisma.coleta.findMany({
      where,
      include: { fundo: { select: { id: true, nome: true, tipo: true } } },
      orderBy: { executadaEm: "desc" },
      take: Math.min(parseInt(limit as string) || 50, 100),
      skip: parseInt(offset as string) || 0,
    }),
    prisma.coleta.count({ where }),
  ]);
  return res.json({ coletas, total });
});

router.get("/:id", optionalAuth, async (req: Request, res: Response) => {
  const { id } = req.params;
  const coleta = await prisma.coleta.findUnique({
    where: { id },
    include: {
      fundo: true,
      _count: { select: { despesas: true, anomalias: true } },
    },
  });
  if (!coleta) {
    return res.status(404).json({ error: "Coleta não encontrada" });
  }
  return res.json(coleta);
});

export default router;
