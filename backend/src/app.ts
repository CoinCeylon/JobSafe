import cors from "cors";
import express from "express";
import type { Deps } from "./deps.js";
import { errorHandler } from "./http.js";
import { escrowRoutes } from "./routes/escrows.js";
import { miscRoutes } from "./routes/misc.js";
import { registryRoutes } from "./routes/registry.js";
import { verifyRoutes } from "./routes/verify.js";

export function createApp(deps: Deps) {
  const app = express();
  app.use(cors({ origin: deps.frontendUrl }));
  app.use(express.json({ limit: "2mb" })); // wallets with many UTxOs
  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", registryRoutes(deps), verifyRoutes(deps), escrowRoutes(deps), miscRoutes(deps));
  app.use(errorHandler);
  return app;
}
