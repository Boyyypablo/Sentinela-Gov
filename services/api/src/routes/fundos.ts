import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { optionalAuth } from "../middleware/auth";
import { TipoFundo } from "@prisma/client";

const router = Router();

router.get("/", optionalAuth, async (_req: Request, res: Response) => {
  const fundos = await prisma.fundo.findMany({
    orderBy: { tipo: "asc" },
    include: {
      _count: { select: { coletas: true } },
    },
  });
  return res.json(fundos);
});

router.get("/:id", optionalAuth, async (req: Request, res: Response) => {
  const { id } = req.params;
  const fundo = await prisma.fundo.findUnique({
    where: { id },
    include: {
      coletas: {
        take: 10,
        orderBy: { executadaEm: "desc" },
      },
    },
  });
  if (!fundo) {
    return res.status(404).json({ error: "Fundo não encontrado" });
  }
  return res.json(fundo);
});

router.get("/tipo/:tipo", optionalAuth, async (req: Request, res: Response) => {
  const tipo = req.params.tipo as TipoFundo;
  if (!["seguranca", "saude", "transito"].includes(tipo)) {
    return res.status(400).json({ error: "Tipo inválido" });
  }
  const fundos = await prisma.fundo.findMany({
    where: { tipo },
    include: { _count: { select: { coletas: true } } },
  });
  return res.json(fundos);
});

export default router;
