import { config } from "../config.js";
import type { ChunkStrategy } from "./chunk.js";
import { chunkDocuments } from "./chunk.js";
import { embedChunks } from "./embed.js";
import { parseDocuments } from "./parse.js";
import type { IndexedChunk } from "../types.js";

let store: IndexedChunk[] = [];
let loadedStrategy: ChunkStrategy | null = null;

export async function loadIndex(
  strategy: ChunkStrategy = config.chunkStrategy,
  force = false,
): Promise<IndexedChunk[]> {
  if (!force && store.length > 0 && loadedStrategy === strategy) {
    return store;
  }
  const docs = await parseDocuments(config.docsDir);
  const chunks = chunkDocuments(docs, strategy);
  store = await embedChunks(chunks);
  loadedStrategy = strategy;
  return store;
}

export function getIndex(): IndexedChunk[] {
  if (store.length === 0) {
    throw new Error("Knowledge index is not loaded");
  }
  return store;
}

export function getLoadedStrategy(): ChunkStrategy | null {
  return loadedStrategy;
}
