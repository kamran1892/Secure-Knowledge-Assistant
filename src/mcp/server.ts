import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  toolGetDocumentSection,
  toolListSources,
  toolSearchKnowledge,
  type ToolContext,
} from "../tools.js";

export function createMcpServer(ctx: ToolContext): McpServer {
  const server = new McpServer({
    name: "secure-knowledge-assistant",
    version: "1.0.0",
  });

  server.registerTool(
    "search_knowledge",
    {
      description:
        "Search company policy documents the caller is allowed to see. Team is taken from the API key, never from the query.",
      inputSchema: {
        query: z.string().describe("Natural-language search query"),
      },
    },
    async ({ query }) => {
      const payload = await toolSearchKnowledge(query, ctx);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(payload) }],
      };
    },
  );

  server.registerTool(
    "get_document_section",
    {
      description:
        "Fetch one document section by id and section slug. Missing and unauthorised sections return the same payload.",
      inputSchema: {
        doc_id: z.string(),
        section: z.string(),
      },
    },
    async ({ doc_id, section }) => {
      const payload = await toolGetDocumentSection(doc_id, section, ctx);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(payload) }],
      };
    },
  );

  server.registerTool(
    "list_sources",
    {
      description:
        "List document titles the caller is allowed to search. Does not include superseded versions.",
    },
    async () => {
      const payload = await toolListSources(ctx);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(payload) }],
      };
    },
  );

  return server;
}
