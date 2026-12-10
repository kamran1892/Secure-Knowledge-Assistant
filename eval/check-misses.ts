import { loadIndex } from "../src/ingest/index.js";
import { searchKnowledge } from "../src/retrieve/search.js";
import { ask } from "../src/agent/graph.js";

await loadIndex("subsection");
const questions = [
  "What is the retirement match?",
  "What does the Singapore office provide instead of a cafeteria?",
  "How long do I have to report a lost laptop, and how long to report an accident?",
  "When does a Severity 1 incident escalate if no one acknowledges it?",
];
for (const q of questions) {
  const hits = await searchKnowledge(q, "general", 8);
  console.log("\nQ:", q);
  console.log(
    hits.map(
      (hit) =>
        `${hit.score.toFixed(3)} ${hit.chunk.section} (${hit.chunk.doc_id})`,
    ),
  );
  const result = await ask(q, "general");
  console.log("A:", result.answer);
  console.log("C:", result.citations);
}
