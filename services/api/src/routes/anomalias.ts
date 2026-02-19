import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { optionalAuth } from "../middleware/auth";
import { TipoAnomalia } from "@prisma/client";

const router = Router();

router.get("/", optionalAuth, async (req: Request, res: Response) => {
  const { coletaId, tipo, limit = "50", offset = "0" } = req.query;
  const where: Record<string, unknown> = {};
  if (coletaId && typeof coletaId === "string") where.coletaId = coletaId;
  if (tipo && typeof tipo === "string") where.tipo = tipo as TipoAnomalia;

  const [anomalias, total] = await Promise.all([
    prisma.anomalia.findMany({
      where,
      include: { coleta: { select: { fundo: { select: { nome: true } } } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(parseInt(limit as string) || 50, 100),
      skip: parseInt(offset as string) || 0,
    }),
    prisma.anomalia.count({ where }),
  ]);
  return res.json({ anomalias, total });
});

router.get("/:id", optionalAuth, async (req: Request, res: Response) => {
  const { id } = req.params;
  const anomalia = await prisma.anomalia.findUnique({
    where: { id },
    include: { coleta: { include: { fundo: true } } },
  });
  if (!anomalia) {
    return res.status(404).json({ error: "Anomalia não encontrada" });
  }
  return res.json(anomalia);
});

export default router;
