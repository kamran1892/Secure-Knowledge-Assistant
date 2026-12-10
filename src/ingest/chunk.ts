import type { Chunk, DocumentMeta } from "../types.js";

export type ChunkStrategy = "chapter" | "subsection";

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface HeadingBlock {
  headingLevel: 2 | 3;
  heading: string;
  parent?: string;
  lines: string[];
}

function stripH1(body: string): string {
  return body.replace(/^\s*#\s+[^\n]+\n?/, "");
}

function collectBlocks(body: string): HeadingBlock[] {
  const lines = stripH1(body).split(/\n/);
  const blocks: HeadingBlock[] = [];
  let current: HeadingBlock | null = null;
  let currentH2 = "";

  const push = () => {
    if (current && current.lines.join("\n").trim().length > 0) {
      blocks.push(current);
    }
  };

  for (const line of lines) {
    const h3 = line.match(/^###\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    if (h3) {
      push();
      current = {
        headingLevel: 3,
        heading: h3[1].trim(),
        parent: currentH2 || undefined,
        lines: [],
      };
      continue;
    }
    if (h2) {
      push();
      currentH2 = h2[1].trim();
      current = {
        headingLevel: 2,
        heading: currentH2,
        lines: [],
      };
      continue;
    }
    if (current) {
      current.lines.push(line);
    }
  }
  push();
  return blocks;
}

export function chunkDocument(
  body: string,
  meta: DocumentMeta,
  strategy: ChunkStrategy,
): Chunk[] {
  const blocks = collectBlocks(body);
  const useSubsections =
    strategy === "subsection" &&
    (meta.doc_id === "all-employee-handbook" ||
      blocks.some((block) => block.headingLevel === 3));

  const chosen = useSubsections
    ? blocks.filter((block) => block.headingLevel === 3).length > 0
      ? blocks.filter((block) => block.headingLevel === 3)
      : blocks
    : mergeChapters(blocks);

  return chosen.map((block, index) => {
    const text = `${block.heading}\n${block.lines.join("\n")}`.trim();
    return {
      id: `${meta.doc_id}::${block.headingLevel}::${slugify(block.heading)}::${index}`,
      text,
      title: meta.title,
      doc_id: meta.doc_id,
      team: meta.team,
      date: meta.date,
      version: meta.version,
      section: block.heading,
      sectionSlug: slugify(block.heading),
      parentSection: block.parent,
      headingLevel: block.headingLevel,
    };
  });
}

function mergeChapters(blocks: HeadingBlock[]): HeadingBlock[] {
  const chapters: HeadingBlock[] = [];
  for (const block of blocks) {
    if (block.headingLevel === 2) {
      chapters.push({
        headingLevel: 2,
        heading: block.heading,
        lines: [...block.lines],
      });
      continue;
    }
    const parent = chapters[chapters.length - 1];
    if (!parent) {
      chapters.push({ ...block, headingLevel: 2 });
      continue;
    }
    parent.lines.push("", `### ${block.heading}`, ...block.lines);
  }
  return chapters;
}

export function chunkDocuments(
  docs: { meta: DocumentMeta; body: string }[],
  strategy: ChunkStrategy,
): Chunk[] {
  return docs.flatMap((doc) => chunkDocument(doc.body, doc.meta, strategy));
}
