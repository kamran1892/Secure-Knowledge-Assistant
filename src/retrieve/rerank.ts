import type { SearchHit } from "../types.js";

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2);
}

export function lexicalScore(query: string, text: string): number {
  const queryTokens = tokens(query);
  if (queryTokens.length === 0) return 0;
  const haystack = new Set(tokens(text));
  const hits = queryTokens.filter((token) => haystack.has(token)).length;
  return hits / queryTokens.length;
}

function phraseBonus(query: string, text: string): number {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const phrases = q.match(/[a-z0-9]+ [a-z0-9]+/g) ?? [];
  if (phrases.length === 0) return 0;
  const hits = phrases.filter((phrase) => t.includes(phrase)).length;
  return hits / phrases.length;
}

export function rerank(query: string, hits: SearchHit[]): SearchHit[] {
  return hits
    .map((hit) => {
      const heading = `${hit.chunk.title} ${hit.chunk.section} ${hit.chunk.parentSection ?? ""}`;
      const lexical = lexicalScore(query, hit.chunk.text);
      const head = lexicalScore(query, heading);
      const phrase = Math.max(
        phraseBonus(query, hit.chunk.text),
        phraseBonus(query, heading),
      );
      const faqPenalty = /^26\./.test(hit.chunk.section) ? 0.18 : 0;
      return {
        ...hit,
        score:
          0.5 * hit.score + 0.2 * lexical + 0.2 * head + 0.1 * phrase - faqPenalty,
      };
    })
    .sort((a, b) => b.score - a.score);
}
