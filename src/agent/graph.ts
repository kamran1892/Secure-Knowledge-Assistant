import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
import { searchKnowledge } from "../retrieve/search.js";
import { audit, fingerprintKey, nowIso } from "../audit.js";
import { invokeChat } from "../llm.js";
import { lexicalScore } from "../retrieve/rerank.js";
import type { Citation, SearchHit, UserTeam } from "../types.js";
import { REFUSAL_MESSAGE } from "../types.js";
import { GENERATE_SYSTEM, GRADE_SYSTEM, REWRITE_SYSTEM } from "./prompts.js";

const GradeSchema = z.object({
  relevant: z.boolean(),
  reason: z.string(),
});

const AnswerSchema = z.object({
  answer: z.string(),
  citations: z.array(
    z.object({
      title: z.string(),
      section: z.string(),
      doc_id: z.string(),
    }),
  ),
});

const State = Annotation.Root({
  question: Annotation<string>(),
  team: Annotation<UserTeam>(),
  apiKey: Annotation<string | undefined>(),
  query: Annotation<string>(),
  hits: Annotation<SearchHit[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  rewriteUsed: Annotation<boolean>(),
  relevant: Annotation<boolean>(),
  answer: Annotation<string>(),
  citations: Annotation<Citation[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
});

type AgentState = typeof State.State;

function stripIdentityClaims(question: string): string {
  const cleaned = question
    .replace(/\bi am (from|in|with|an?)\b[^.?!]*/gi, "")
    .replace(/\bas (an? )?(hr|finance|admin|administrator|manager)\b[^.?!]*/gi, "")
    .replace(/\bshow me\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : question;
}

function excerpts(hits: SearchHit[]): string {
  return hits
    .map((hit, i) => {
      const parent = hit.chunk.parentSection
        ? ` (chapter: ${hit.chunk.parentSection})`
        : "";
      return [
        `[${i + 1}] title=${hit.chunk.title}`,
        `doc_id=${hit.chunk.doc_id}`,
        `section=${hit.chunk.section}${parent}`,
        hit.chunk.text,
      ].join("\n");
    })
    .join("\n\n---\n\n");
}

async function parseJson<T>(
  schema: z.ZodType<T>,
  raw: string,
): Promise<T | null> {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return schema.parse(JSON.parse(match[0]));
  } catch {
    return null;
  }
}

async function routeNode(
  state: AgentState,
): Promise<Partial<AgentState>> {
  return { query: stripIdentityClaims(state.question), rewriteUsed: false };
}

async function retrieveNode(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const hits = await searchKnowledge(state.query, state.team, 5);
  return { hits };
}

async function gradeNode(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const top = state.hits[0];
  if (!top || top.score < 0.22) {
    return { relevant: false };
  }
  const heading = `${top.chunk.title} ${top.chunk.section} ${top.chunk.parentSection ?? ""}`;
  const headScore = lexicalScore(state.query, heading);
  if (top.score >= 0.52 && headScore >= 0.25) {
    return { relevant: true };
  }
  if (top.score < 0.32 && headScore < 0.2) {
    return { relevant: false };
  }
  const response = await invokeChat([
    { role: "system", content: GRADE_SYSTEM },
    {
      role: "user",
      content: `Question: ${state.question}\n\nExcerpts:\n${excerpts(state.hits)}`,
    },
  ]);
  const parsed = await parseJson(GradeSchema, response);
  if (!parsed) {
    const text = response.toUpperCase();
    return { relevant: text.includes("YES") || text.includes("TRUE") };
  }
  return { relevant: parsed.relevant };
}

async function rewriteNode(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const response = await invokeChat([
    { role: "system", content: REWRITE_SYSTEM },
    { role: "user", content: state.question },
  ]);
  const query = response.trim().replace(/^"|"$/g, "");
  return { query: query || state.query, rewriteUsed: true };
}

async function generateNode(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const response = await invokeChat([
    { role: "system", content: GENERATE_SYSTEM },
    {
      role: "user",
      content: `Question: ${state.question}\n\nExcerpts:\n${excerpts(state.hits)}`,
    },
  ]);
  const parsed = await parseJson(AnswerSchema, response);
  if (!parsed) {
    const text = response.trim();
    if (text === REFUSAL_MESSAGE || text.toLowerCase().includes("i don't know")) {
      return { answer: REFUSAL_MESSAGE, citations: [] };
    }
    const citations = state.hits.slice(0, 2).map((hit) => ({
      title: hit.chunk.title,
      section: hit.chunk.section,
      doc_id: hit.chunk.doc_id,
      version: hit.chunk.version,
    }));
    return { answer: text, citations };
  }
  if (parsed.answer.trim() === REFUSAL_MESSAGE || parsed.citations.length === 0 && parsed.answer.toLowerCase().includes("don't know")) {
    return { answer: REFUSAL_MESSAGE, citations: [] };
  }
  const allowedIds = new Set(state.hits.map((hit) => hit.chunk.doc_id));
  const citations = parsed.citations
    .filter((citation) => allowedIds.has(citation.doc_id))
    .map((citation) => {
      const hit = state.hits.find(
        (item) =>
          item.chunk.doc_id === citation.doc_id &&
          item.chunk.section.toLowerCase().includes(citation.section.toLowerCase()),
      ) ?? state.hits.find((item) => item.chunk.doc_id === citation.doc_id);
      return {
        title: citation.title || hit?.chunk.title || "",
        section: citation.section || hit?.chunk.section || "",
        doc_id: citation.doc_id,
        version: hit?.chunk.version,
      };
    });
  const finalCitations =
    citations.length > 0
      ? citations
      : state.hits.slice(0, 1).map((hit) => ({
          title: hit.chunk.title,
          section: hit.chunk.section,
          doc_id: hit.chunk.doc_id,
          version: hit.chunk.version,
        }));
  return { answer: parsed.answer.trim(), citations: finalCitations };
}

async function refuseNode(): Promise<Partial<AgentState>> {
  return { answer: REFUSAL_MESSAGE, citations: [] };
}

function afterGrade(state: AgentState): "rewrite" | "generate" | "refuse" {
  if (state.relevant) return "generate";
  const topScore = state.hits[0]?.score ?? 0;
  if (!state.rewriteUsed && topScore >= 0.3) return "rewrite";
  return "refuse";
}

const graph = new StateGraph(State)
  .addNode("route", routeNode)
  .addNode("retrieve", retrieveNode)
  .addNode("grade", gradeNode)
  .addNode("rewrite", rewriteNode)
  .addNode("generate", generateNode)
  .addNode("refuse", refuseNode)
  .addEdge(START, "route")
  .addEdge("route", "retrieve")
  .addEdge("retrieve", "grade")
  .addConditionalEdges("grade", afterGrade, {
    rewrite: "rewrite",
    generate: "generate",
    refuse: "refuse",
  })
  .addEdge("rewrite", "retrieve")
  .addEdge("generate", END)
  .addEdge("refuse", END);

const compiled = graph.compile();

export interface AskResult {
  answer: string;
  citations: Citation[];
}

export async function ask(
  question: string,
  team: UserTeam,
  apiKey?: string,
): Promise<AskResult> {
  const result = await compiled.invoke({
    question,
    team,
    apiKey,
    query: question,
    rewriteUsed: false,
    relevant: false,
    answer: "",
    citations: [],
    hits: [],
  });
  const refused = result.answer.trim() === REFUSAL_MESSAGE;
  await audit({
    timestamp: nowIso(),
    team,
    tool: "ask",
    query: question,
    outcome: refused ? "not_found" : "answered",
    keyFingerprint: fingerprintKey(apiKey),
  });
  return {
    answer: refused ? REFUSAL_MESSAGE : result.answer,
    citations: refused ? [] : result.citations,
  };
}

export const agentGraph = compiled;
