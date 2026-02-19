import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { config } from "../config";
import { authMiddleware, JwtPayload } from "../middleware/auth";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  senha: z.string().min(6),
  nome: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  senha: z.string(),
});

router.post("/register", async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { email, senha, nome } = parsed.data;
  const exists = await prisma.usuario.findUnique({ where: { email } });
  if (exists) {
    return res.status(409).json({ error: "Email já cadastrado" });
  }
  const senhaHash = await bcrypt.hash(senha, 10);
  const usuario = await prisma.usuario.create({
    data: { email, senhaHash, nome },
    select: { id: true, email: true, nome: true, createdAt: true },
  });
  const token = jwt.sign(
    { userId: usuario.id, email: usuario.email },
    config.jwt.secret,
    { expiresIn: "7d" }
  );
  return res.status(201).json({ usuario, token });
});

router.post("/login", async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { email, senha } = parsed.data;
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.ativo) {
    return res.status(401).json({ error: "Credenciais inválidas" });
  }
  const ok = await bcrypt.compare(senha, usuario.senhaHash);
  if (!ok) {
    return res.status(401).json({ error: "Credenciais inválidas" });
  }
  const token = jwt.sign(
    { userId: usuario.id, email: usuario.email },
    config.jwt.secret,
    { expiresIn: "7d" }
  );
  return res.json({
    usuario: { id: usuario.id, email: usuario.email, nome: usuario.nome },
    token,
  });
});

router.get("/me", authMiddleware, async (req: Request, res: Response) => {
  const user = req.user!;
  const usuario = await prisma.usuario.findUnique({
    where: { id: user.userId },
    select: { id: true, email: true, nome: true, ativo: true },
  });
  if (!usuario) {
    return res.status(404).json({ error: "Usuário não encontrado" });
  }
  return res.json(usuario);
});

export default router;
