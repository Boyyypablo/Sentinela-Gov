import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";

import { config } from "./config";
import authRoutes from "./routes/auth";
import fundosRoutes from "./routes/fundos";
import coletasRoutes from "./routes/coletas";
import despesasRoutes from "./routes/despesas";
import anomaliasRoutes from "./routes/anomalias";
import dashboardRoutes from "./routes/dashboard";

const app = express();
app.use(cors());
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: "Muitas requisições. Tente novamente mais tarde." },
});
app.use("/api/", limiter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "api" });
});

app.get("/", (_req, res) => {
  res.json({ message: "Sentinela-Gov API", version: "0.1.0" });
});

app.use("/api/auth", authRoutes);
app.use("/api/fundos", fundosRoutes);
app.use("/api/coletas", coletasRoutes);
app.use("/api/despesas", despesasRoutes);
app.use("/api/anomalias", anomaliasRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.listen(config.port, () => {
  console.log(`API rodando na porta ${config.port}`);
});
