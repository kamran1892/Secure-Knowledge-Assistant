import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { resolveTeam } from "../auth.js";
import { loadIndex } from "../ingest/index.js";
import { createMcpServer } from "./server.js";

async function main() {
  await loadIndex();
  const apiKey = process.env.API_KEY ?? process.env.MCP_API_KEY;
  const team = resolveTeam(apiKey);
  const server = createMcpServer({ team, apiKey });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
