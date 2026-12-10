import { visibleChunks } from "../acl.js";
import { getIndex } from "../ingest/index.js";
import { embedQuery } from "../ingest/embed.js";
import { slugify } from "../ingest/chunk.js";
import { rerank } from "./rerank.js";
import type { IndexedChunk, SearchHit, UserTeam } from "../types.js";
import { NOT_FOUND_PAYLOAD, REFUSAL_MESSAGE } from "../types.js";

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function searchKnowledge(
  query: string,
  team: UserTeam,
  k = 8,
): Promise<SearchHit[]> {
  const allowed = visibleChunks(getIndex(), team);
  if (allowed.length === 0) return [];
  const queryVec = await embedQuery(query);
  const scored: SearchHit[] = allowed.map((chunk) => ({
    chunk,
    score: cosine(queryVec, chunk.embedding),
  }));
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, Math.max(k * 6, 30));
  return rerank(query, top).slice(0, k);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type SectionLookup =
  | { found: true; chunk: IndexedChunk }
  | { found: false; message: string };

export async function getDocumentSection(
  docId: string,
  section: string,
  team: UserTeam,
): Promise<SectionLookup> {
  await delay(40);
  const allowed = visibleChunks(getIndex(), team);
  const sectionSlug = slugify(section);
  const chunk = allowed.find((item) => {
    const sameDoc = item.doc_id === docId;
    const sameSection =
      item.sectionSlug === sectionSlug ||
      slugify(item.section) === sectionSlug ||
      item.section.toLowerCase() === section.toLowerCase();
    return sameDoc && sameSection;
  });
  if (!chunk) {
    return { ...NOT_FOUND_PAYLOAD };
  }
  return { found: true, chunk };
}

export function listSources(team: UserTeam): {
  title: string;
  doc_id: string;
  team: string;
  date: string;
  version: string;
}[] {
  const allowed = visibleChunks(getIndex(), team);
  const seen = new Map<string, (typeof allowed)[number]>();
  for (const chunk of allowed) {
    if (!seen.has(chunk.doc_id)) {
      seen.set(chunk.doc_id, chunk);
    }
  }
  return [...seen.values()]
    .map((chunk) => ({
      title: chunk.title,
      doc_id: chunk.doc_id,
      team: chunk.team,
      date: chunk.date,
      version: chunk.version,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export { REFUSAL_MESSAGE };
