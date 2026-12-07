import { AiProviderError } from "@/lib/ai/errors";

export const EMBEDDING_DIMENSIONS = 768;
export type EmbeddingBatch = { vectors: number[][]; model: string; version: string; dimensions: number };
export interface EmbeddingProvider {
  embed(texts: readonly string[], purpose: "rag_document_embedding" | "rag_query_embedding"): Promise<EmbeddingBatch>;
}

export function validateVector(vector: unknown, dimensions = EMBEDDING_DIMENSIONS): number[] {
  if (!Array.isArray(vector) || vector.length !== dimensions
    || vector.some(value => typeof value !== "number" || !Number.isFinite(value))) {
    throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT");
  }
  return vector as number[];
}
