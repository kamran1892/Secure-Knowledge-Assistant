import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { TaskType } from "@google/generative-ai";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { config, geminiApiKey } from "../config.js";
import type { Chunk, IndexedChunk } from "../types.js";

interface CacheFile {
  model: string;
  vectors: Record<string, number[]>;
}

function contentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const message = error instanceof Error ? error.message : String(error);
      const retryIn = message.match(/retry in ([\d.]+)s/i);
      const waitMs = retryIn
        ? Math.ceil(Number(retryIn[1]) * 1000) + 500
        : Math.min(30_000, 1500 * 2 ** attempt);
      process.stderr.write(
        `${label} failed (attempt ${attempt + 1}): ${message.slice(0, 180)}\nwaiting ${waitMs}ms\n`,
      );
      await delay(waitMs);
    }
  }
  throw last;
}

async function loadCache(): Promise<CacheFile> {
  try {
    const raw = await readFile(config.embeddingCachePath, "utf8");
    const parsed = JSON.parse(raw) as CacheFile;
    if (parsed.model !== config.embedModel) {
      return { model: config.embedModel, vectors: {} };
    }
    return parsed;
  } catch {
    return { model: config.embedModel, vectors: {} };
  }
}

async function saveCache(cache: CacheFile): Promise<void> {
  await mkdir(path.dirname(config.embeddingCachePath), { recursive: true });
  await writeFile(config.embeddingCachePath, JSON.stringify(cache));
}

function documentEmbedder(): GoogleGenerativeAIEmbeddings {
  return new GoogleGenerativeAIEmbeddings({
    apiKey: geminiApiKey(),
    model: config.embedModel,
    taskType: TaskType.RETRIEVAL_DOCUMENT,
    maxRetries: 0,
  });
}

function queryEmbedder(): GoogleGenerativeAIEmbeddings {
  return new GoogleGenerativeAIEmbeddings({
    apiKey: geminiApiKey(),
    model: config.embedModel,
    taskType: TaskType.RETRIEVAL_QUERY,
    maxRetries: 0,
  });
}

export async function embedChunks(chunks: Chunk[]): Promise<IndexedChunk[]> {
  const cache = await loadCache();
  const client = documentEmbedder();
  const indexed: IndexedChunk[] = chunks.map((chunk) => {
    const hash = contentHash(`v2:${config.embedModel}:${chunk.id}:${chunk.text}`);
    return { ...chunk, embedding: cache.vectors[hash] ?? [] };
  });

  const pending = indexed
    .map((chunk, index) => ({
      index,
      hash: contentHash(`v2:${config.embedModel}:${chunk.id}:${chunk.text}`),
      text: `${chunk.title} — ${chunk.section}\n${chunk.text}`,
    }))
    .filter((item) => indexed[item.index].embedding.length === 0);

  process.stderr.write(
    `Embedding ${pending.length} chunks (${chunks.length - pending.length} cached)...\n`,
  );

  const size = 8;
  for (let i = 0; i < pending.length; i += size) {
    const slice = pending.slice(i, i + size);
    const vectors = await withRetry(
      () => client.embedDocuments(slice.map((item) => item.text)),
      "embedDocuments",
    );
    slice.forEach((item, offset) => {
      const vector = vectors[offset] ?? [];
      if (vector.length === 0) {
        throw new Error(`Empty embedding for chunk ${item.hash}`);
      }
      indexed[item.index].embedding = vector;
      cache.vectors[item.hash] = vector;
    });
    await saveCache(cache);
    process.stderr.write(
      `Embedded ${Math.min(i + size, pending.length)}/${pending.length}\n`,
    );
    if (i + size < pending.length) {
      await delay(4000);
    }
  }

  const ready = indexed.filter((chunk) => chunk.embedding.length > 0);
  if (ready.length !== chunks.length) {
    throw new Error(`Embedded ${ready.length} of ${chunks.length} chunks`);
  }
  return ready;
}

const queryCache = new Map<string, number[]>();

export async function embedQuery(text: string): Promise<number[]> {
  const key = `${config.embedModel}:${text}`;
  const cached = queryCache.get(key);
  if (cached) return cached;
  const client = queryEmbedder();
  const vector = await withRetry(() => client.embedQuery(text), "embedQuery");
  queryCache.set(key, vector);
  return vector;
}
