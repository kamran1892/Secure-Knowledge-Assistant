import { loadIndex } from "../src/ingest/index.js";
import { searchKnowledge, listSources } from "../src/retrieve/search.js";

await loadIndex("subsection");
const hits = await searchKnowledge("How many days of annual leave do employees get?", "hr", 5);
console.log(
  hits.map((hit) => ({
    title: hit.chunk.title,
    section: hit.chunk.section,
    version: hit.chunk.version,
    team: hit.chunk.team,
    score: hit.score.toFixed(3),
    snippet: hit.chunk.text.slice(0, 80),
  })),
);
const finance = await searchKnowledge("salary bands", "finance", 5);
console.log(
  "finance salary bands",
  finance.map((hit) => `${hit.chunk.team}:${hit.chunk.doc_id}:${hit.chunk.title}`),
);
console.log(
  "general sources",
  listSources("general").map((item) => item.title),
);
