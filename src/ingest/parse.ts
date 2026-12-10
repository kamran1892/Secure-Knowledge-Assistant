import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { isSuperseded } from "../acl.js";
import type { DocTeam, DocumentMeta } from "../types.js";

const DOC_TEAMS: DocTeam[] = ["hr", "finance", "all"];

function asTeam(value: unknown): DocTeam {
  const team = String(value ?? "").toLowerCase();
  if (DOC_TEAMS.includes(team as DocTeam)) {
    return team as DocTeam;
  }
  throw new Error(`Invalid team tag: ${value}`);
}

export interface ParsedDocument {
  meta: DocumentMeta;
  body: string;
}

export async function parseDocuments(docsDir: string): Promise<ParsedDocument[]> {
  const names = (await readdir(docsDir)).filter((name) => name.endsWith(".md"));
  const parsed: ParsedDocument[] = [];

  for (const name of names) {
    const sourcePath = path.join(docsDir, name);
    const raw = await readFile(sourcePath, "utf8");
    const { data, content } = matter(raw);
    parsed.push({
      meta: {
        title: String(data.title ?? name),
        doc_id: String(data.doc_id ?? ""),
        team: asTeam(data.team),
        date: String(data.date ?? ""),
        version: String(data.version ?? "0"),
        status: String(data.status ?? "current"),
        sourcePath,
      },
      body: content,
    });
  }

  return selectCurrentVersions(parsed);
}

function versionRank(version: string): number {
  return version
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0)
    .reduce((acc, n) => acc * 1000 + n, 0);
}

function selectCurrentVersions(docs: ParsedDocument[]): ParsedDocument[] {
  const byId = new Map<string, ParsedDocument[]>();
  for (const doc of docs) {
    if (!doc.meta.doc_id) continue;
    const list = byId.get(doc.meta.doc_id) ?? [];
    list.push(doc);
    byId.set(doc.meta.doc_id, list);
  }

  const selected: ParsedDocument[] = [];
  for (const group of byId.values()) {
    const current = group
      .filter((doc) => !isSuperseded(doc.meta.status))
      .sort((a, b) => versionRank(b.meta.version) - versionRank(a.meta.version));
    if (current.length > 0) {
      selected.push(current[0]);
    }
  }
  return selected;
}
