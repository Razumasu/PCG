import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import fs from "node:fs";
import path from "node:path";
import { ZodError } from "zod";
import { config } from "./config.js";
import { createApiRouter } from "./routes/api.js";
import { handleMcpMethodNotAllowed, handleMcpPost, mcpAuthMiddleware } from "./mcp/server.js";

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "10mb" }));

  // REST API
  app.use("/api", createApiRouter());

  // MCP Streamable HTTP endpoint
  app.post("/mcp", mcpAuthMiddleware, (req, res) => {
    void handleMcpPost(req, res);
  });
  app.get("/mcp", mcpAuthMiddleware, handleMcpMethodNotAllowed);
  app.delete("/mcp", mcpAuthMiddleware, handleMcpMethodNotAllowed);

  // Serve built React frontend when present (production / Docker)
  if (fs.existsSync(config.webDistDir)) {
    app.use(express.static(config.webDistDir));
    app.get("/{*splat}", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/mcp")) {
        next();
        return;
      }
      res.sendFile(path.join(config.webDistDir, "index.html"));
    });
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: "Validation error",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
      return;
    }

    const status = (err as { status?: number })?.status;
    const message = err instanceof Error ? err.message : "Internal server error";
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ error: message });
      return;
    }

    console.error("Unhandled server error:", err);
    res.status(500).json({ error: message });
  });

  return app;
}
