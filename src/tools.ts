import { audit, fingerprintKey, nowIso } from "./audit.js";
import {
  getDocumentSection,
  listSources,
  searchKnowledge,
} from "./retrieve/search.js";
import { NOT_FOUND_PAYLOAD, REFUSAL_MESSAGE, type UserTeam } from "./types.js";

export interface ToolContext {
  team: UserTeam;
  apiKey?: string;
}

function formatHit(hit: Awaited<ReturnType<typeof searchKnowledge>>[number]) {
  return {
    title: hit.chunk.title,
    section: hit.chunk.section,
    parent_section: hit.chunk.parentSection,
    doc_id: hit.chunk.doc_id,
    version: hit.chunk.version,
    text: hit.chunk.text,
    score: Number(hit.score.toFixed(4)),
  };
}

export async function toolSearchKnowledge(query: string, ctx: ToolContext) {
  const hits = await searchKnowledge(query, ctx.team);
  const outcome = hits.length === 0 ? "not_found" : "ok";
  await audit({
    timestamp: nowIso(),
    team: ctx.team,
    tool: "search_knowledge",
    query,
    outcome,
    keyFingerprint: fingerprintKey(ctx.apiKey),
  });
  if (hits.length === 0) {
    return { results: [], message: REFUSAL_MESSAGE };
  }
  return { results: hits.map(formatHit) };
}

export async function toolGetDocumentSection(
  docId: string,
  section: string,
  ctx: ToolContext,
) {
  const result = await getDocumentSection(docId, section, ctx.team);
  await audit({
    timestamp: nowIso(),
    team: ctx.team,
    tool: "get_document_section",
    query: `${docId}/${section}`,
    outcome: result.found ? "ok" : "not_found",
    keyFingerprint: fingerprintKey(ctx.apiKey),
  });
  if (!result.found) {
    return { ...NOT_FOUND_PAYLOAD };
  }
  return {
    found: true,
    title: result.chunk.title,
    section: result.chunk.section,
    parent_section: result.chunk.parentSection,
    doc_id: result.chunk.doc_id,
    version: result.chunk.version,
    text: result.chunk.text,
  };
}

export async function toolListSources(ctx: ToolContext) {
  const sources = listSources(ctx.team);
  await audit({
    timestamp: nowIso(),
    team: ctx.team,
    tool: "list_sources",
    query: "",
    outcome: "list",
    keyFingerprint: fingerprintKey(ctx.apiKey),
  });
  return { sources };
}
