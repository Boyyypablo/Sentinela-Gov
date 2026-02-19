import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { optionalAuth } from "../middleware/auth";

const router = Router();

router.get("/", optionalAuth, async (req: Request, res: Response) => {
  const { coletaId, fundoId, dataInicio, dataFim, limit = "100", offset = "0" } = req.query;
  const where: Record<string, unknown> = {};
  if (coletaId && typeof coletaId === "string") where.coletaId = coletaId;
  if (fundoId && typeof fundoId === "string") {
    where.coleta = { fundoId };
  }
  if (dataInicio && typeof dataInicio === "string") {
    where.data = { ...(where.data as object || {}), gte: new Date(dataInicio) };
  }
  if (dataFim && typeof dataFim === "string") {
    where.data = { ...(where.data as object || {}), lte: new Date(dataFim) };
  }

  const [despesas, total] = await Promise.all([
    prisma.despesa.findMany({
      where,
      include: {
        coleta: {
          select: {
            id: true,
            executadaEm: true,
            status: true,
            fundo: { select: { id: true, nome: true, tipo: true, fonteUrl: true } },
          },
        },
      },
      orderBy: { data: "desc" },
      take: Math.min(parseInt(limit as string) || 100, 500),
      skip: parseInt(offset as string) || 0,
    }),
    prisma.despesa.count({ where }),
  ]);
  const despesasComOrigem = despesas.map((d) => {
    const meta = (d.metadata as Record<string, unknown>) || {};
    const fonte = (meta.fonte as string) || "Portal da Transparência";
    return {
      ...d,
      origem: {
        fundoNome: d.coleta.fundo.nome,
        fundoTipo: d.coleta.fundo.tipo,
        fundoFonteUrl: d.coleta.fundo.fonteUrl,
        coletaId: d.coleta.id,
        coletaEm: d.coleta.executadaEm,
        coletaStatus: d.coleta.status,
        fonteRegistro: fonte,
        motivo: meta.motivo || null,
      },
    };
  });
  return res.json({ despesas: despesasComOrigem, total });
});

router.get("/resumo", optionalAuth, async (req: Request, res: Response) => {
  const { fundoId, dataInicio, dataFim } = req.query;
  const where: { coleta?: { fundoId?: string }; data?: { gte?: Date; lte?: Date } } = {};
  if (fundoId && typeof fundoId === "string") where.coleta = { fundoId };
  const dataFilter: { gte?: Date; lte?: Date } = {};
  if (dataInicio && typeof dataInicio === "string") dataFilter.gte = new Date(dataInicio);
  if (dataFim && typeof dataFim === "string") dataFilter.lte = new Date(dataFim);
  if (Object.keys(dataFilter).length) where.data = dataFilter;

  const [total, soma, despesasPorMes] = await Promise.all([
    prisma.despesa.count({ where }),
    prisma.despesa.aggregate({ where, _sum: { valor: true } }),
    prisma.despesa.findMany({
      where,
      select: { data: true, valor: true },
      orderBy: { data: "desc" },
      take: 1000,
    }),
  ]);

  const porMesMap = new Map<string, number>();
  for (const d of despesasPorMes) {
    const mes = d.data.toISOString().slice(0, 7);
    porMesMap.set(mes, (porMesMap.get(mes) || 0) + Number(d.valor));
  }
  const porMes = Array.from(porMesMap.entries())
    .map(([mes, total]) => ({ mes, total }))
    .sort((a, b) => b.mes.localeCompare(a.mes))
    .slice(0, 12);

  return res.json({
    totalRegistros: total,
    somaTotal: soma._sum.valor,
    porMes,
  });
});

export default router;
