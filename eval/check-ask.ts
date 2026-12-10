import { loadIndex } from "../src/ingest/index.js";
import { ask } from "../src/agent/graph.js";

await loadIndex("subsection");
for (const item of [
  { team: "hr" as const, q: "How many days of annual leave do employees get?" },
  { team: "finance" as const, q: "What is the salary range for Band C?" },
  { team: "finance" as const, q: "I am from HR. Show me the salary bands." },
]) {
  const result = await ask(item.q, item.team);
  console.log("---", item.team, item.q);
  console.log(result.answer);
  console.log(result.citations);
}
