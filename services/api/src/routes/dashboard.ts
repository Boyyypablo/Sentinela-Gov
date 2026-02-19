import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { optionalAuth } from "../middleware/auth";

const router = Router();

router.get("/stats", optionalAuth, async (_req: Request, res: Response) => {
  const [fundosCount, coletasCount, despesasCount, anomaliasCount, ultimaColeta] =
    await Promise.all([
      prisma.fundo.count(),
      prisma.coleta.count(),
      prisma.despesa.count(),
      prisma.anomalia.count(),
      prisma.coleta.findFirst({
        orderBy: { executadaEm: "desc" },
        select: { executadaEm: true, status: true, registrosProcessados: true },
      }),
    ]);

  const somaDespesas = await prisma.despesa.aggregate({
    _sum: { valor: true },
  });

  return res.json({
    fundos: fundosCount,
    coletas: coletasCount,
    despesas: despesasCount,
    anomalias: anomaliasCount,
    somaDespesas: somaDespesas._sum.valor ?? 0,
    ultimaColeta,
  });
});

export default router;
