import express, { type NextFunction, type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ask } from "../agent/graph.js";
import { AuthError, extractApiKey, resolveTeam } from "../auth.js";
import { audit, fingerprintKey, nowIso } from "../audit.js";
import { createMcpServer } from "../mcp/server.js";
import {
  toolGetDocumentSection,
  toolListSources,
  toolSearchKnowledge,
} from "../tools.js";
import { UNAUTHORIZED_MESSAGE } from "../types.js";

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === "/health") {
      next();
      return;
    }
    try {
      const apiKey = extractApiKey(req);
      const team = resolveTeam(apiKey);
      res.locals.apiKey = apiKey;
      res.locals.team = team;
      next();
    } catch (error) {
      if (error instanceof AuthError) {
        void audit({
          timestamp: nowIso(),
          team: "none",
          tool: req.path,
          query: "",
          outcome: "unauthorized",
          keyFingerprint: fingerprintKey(extractApiKey(req)),
        });
        res.status(401).json({ error: UNAUTHORIZED_MESSAGE });
        return;
      }
      next(error);
    }
  });

  app.post("/ask", async (req, res, next) => {
    try {
      const question = String(req.body?.question ?? "").trim();
      if (!question) {
        res.status(400).json({ error: "question is required" });
        return;
      }
      const result = await ask(question, res.locals.team, res.locals.apiKey);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/tools/search_knowledge", async (req, res, next) => {
    try {
      const query = String(req.body?.query ?? "").trim();
      if (!query) {
        res.status(400).json({ error: "query is required" });
        return;
      }
      res.json(
        await toolSearchKnowledge(query, {
          team: res.locals.team,
          apiKey: res.locals.apiKey,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/tools/get_document_section", async (req, res, next) => {
    try {
      const docId = String(req.body?.doc_id ?? "").trim();
      const section = String(req.body?.section ?? "").trim();
      if (!docId || !section) {
        res.status(400).json({ error: "doc_id and section are required" });
        return;
      }
      res.json(
        await toolGetDocumentSection(docId, section, {
          team: res.locals.team,
          apiKey: res.locals.apiKey,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  app.get("/tools/list_sources", async (req, res, next) => {
    try {
      res.json(
        await toolListSources({
          team: res.locals.team,
          apiKey: res.locals.apiKey,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/mcp", async (req, res, next) => {
    try {
      const server = createMcpServer({
        team: res.locals.team,
        apiKey: res.locals.apiKey,
      });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      next(error);
    }
  });

  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const message = error instanceof Error ? error.message : "internal error";
      res.status(500).json({ error: message });
    },
  );

  return app;
}
