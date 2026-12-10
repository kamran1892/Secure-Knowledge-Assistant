import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocuments } from "../src/ingest/parse.js";
import { chunkDocuments } from "../src/ingest/chunk.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = path.join(root, "data", "sample_docs");

const docs = await parseDocuments(docsDir);
const sub = chunkDocuments(docs, "subsection");
const chap = chunkDocuments(docs, "chapter");

console.log("docs", docs.length);
for (const doc of docs) {
  console.log(
    `- ${doc.meta.doc_id} v${doc.meta.version} team=${doc.meta.team} ${doc.meta.title}`,
  );
}
console.log("subsection chunks", sub.length);
console.log("chapter chunks", chap.length);
console.log(
  "leave sections",
  sub
    .filter((chunk) => chunk.doc_id === "hr-leave-policy")
    .map((chunk) => `${chunk.section} v${chunk.version}`),
);
console.log(
  "v1 present",
  docs.some((doc) => doc.meta.doc_id === "hr-leave-policy" && doc.meta.version === "1.0"),
);
