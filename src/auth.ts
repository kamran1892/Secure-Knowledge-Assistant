import type { Request } from "express";
import { config } from "./config.js";
import type { UserTeam } from "./types.js";
import { UNAUTHORIZED_MESSAGE } from "./types.js";

export class AuthError extends Error {
  status = 401;
  constructor(message = UNAUTHORIZED_MESSAGE) {
    super(message);
    this.name = "AuthError";
  }
}

export function extractApiKey(req: Request): string | undefined {
  const header = req.header("authorization") ?? req.header("Authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    return token.length > 0 ? token : undefined;
  }
  const alt = req.header("x-api-key")?.trim();
  return alt && alt.length > 0 ? alt : undefined;
}

export function resolveTeam(apiKey: string | undefined): UserTeam {
  if (!apiKey) {
    throw new AuthError();
  }
  if (config.revokedKeys.includes(apiKey)) {
    throw new AuthError();
  }
  if (apiKey === config.keys.hr) return "hr";
  if (apiKey === config.keys.finance) return "finance";
  if (apiKey === config.keys.general) return "general";
  throw new AuthError();
}
