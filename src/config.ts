import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(here, "..");

dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export const config = {
  geminiApiKey: required("GEMINI_API_KEY"),
  chatModel: optional("GEMINI_CHAT_MODEL", "gemini-3.5-flash-lite"),
  embedModel: optional("GEMINI_EMBED_MODEL", "gemini-embedding-001"),
  keys: {
    hr: optional("HR_API_KEY", "hr_key"),
    finance: optional("FINANCE_API_KEY", "finance_key"),
    general: optional("GENERAL_API_KEY", "general_key"),
  },
  revokedKeys: optional("REVOKED_API_KEYS", "revoked_key")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean),
  port: Number(optional("PORT", "3000")),
  host: optional("HOST", "0.0.0.0"),
  docsDir: optional(
    "DOCS_DIR",
    path.join(PROJECT_ROOT, "data", "sample_docs"),
  ),
  logsDir: path.join(PROJECT_ROOT, "logs"),
  embeddingCachePath: path.join(PROJECT_ROOT, "data", "index", "embeddings.json"),
  chunkStrategy: optional("CHUNK_STRATEGY", "subsection") as
    | "subsection"
    | "chapter",
};

export function geminiApiKey(): string {
  return config.geminiApiKey;
}
