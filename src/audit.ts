import { createHash } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

export type AuditOutcome =
  | "answered"
  | "not_found"
  | "unauthorized"
  | "list"
  | "ok";

export interface AuditEvent {
  timestamp: string;
  team: string;
  tool: string;
  query: string;
  outcome: AuditOutcome;
  keyFingerprint?: string;
}

export function fingerprintKey(apiKey: string | undefined): string | undefined {
  if (!apiKey) return undefined;
  return createHash("sha256").update(apiKey).digest("hex").slice(0, 12);
}

export async function audit(event: AuditEvent): Promise<void> {
  await mkdir(config.logsDir, { recursive: true });
  const line = JSON.stringify({
    timestamp: event.timestamp,
    team: event.team,
    tool: event.tool,
    query: event.query,
    outcome: event.outcome,
    keyFingerprint: event.keyFingerprint,
  });
  await appendFile(path.join(config.logsDir, "audit.jsonl"), `${line}\n`);
}

export function nowIso(): string {
  return new Date().toISOString();
}
