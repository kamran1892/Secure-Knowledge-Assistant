export type DocTeam = "hr" | "finance" | "all";
export type UserTeam = "hr" | "finance" | "general";

export interface DocumentMeta {
  title: string;
  doc_id: string;
  team: DocTeam;
  date: string;
  version: string;
  status: string;
  sourcePath: string;
}

export interface Chunk {
  id: string;
  text: string;
  title: string;
  doc_id: string;
  team: DocTeam;
  date: string;
  version: string;
  section: string;
  sectionSlug: string;
  parentSection?: string;
  headingLevel: 2 | 3;
}

export interface IndexedChunk extends Chunk {
  embedding: number[];
}

export interface Citation {
  title: string;
  section: string;
  doc_id: string;
  version?: string;
}

export interface SearchHit {
  chunk: IndexedChunk;
  score: number;
}

export const REFUSAL_MESSAGE = "I don't know.";
export const UNAUTHORIZED_MESSAGE = "Unauthorized";
export const NOT_FOUND_PAYLOAD = {
  found: false as const,
  message: REFUSAL_MESSAGE,
};
