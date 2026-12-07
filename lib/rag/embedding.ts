import "server-only";
import { AiProviderError, boundedAiTimeout } from "@/lib/ai/errors";
import { logInference } from "@/lib/ai/metrics";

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

/** Only a loopback Ollama embedding endpoint is supported in this phase. */
export class OllamaEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly model = process.env.RAG_EMBED_MODEL?.trim() ?? "",
    private readonly baseUrl = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
    private readonly timeoutMs = Number(process.env.AI_TIMEOUT_MS || 30000)) {}

  async embed(texts: readonly string[], purpose: "rag_document_embedding" | "rag_query_embedding"): Promise<EmbeddingBatch> {
    if (!this.model || !/^[A-Za-z0-9._:-]{2,100}$/.test(this.model)) throw new AiProviderError("AI_INVALID_CONFIG");
    if (!texts.length || texts.length > 16 || texts.some(text=>!text.trim() || text.length > 4000))
      throw new AiProviderError("AI_INVALID_CONFIG");
    let url: URL;
    try { url = new URL(this.baseUrl); }
    catch { throw new AiProviderError("AI_INVALID_CONFIG"); }
    if (url.protocol !== "http:" || !["127.0.0.1","localhost","[::1]"].includes(url.hostname)
      || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
      throw new AiProviderError("AI_INVALID_CONFIG");
    const started = Date.now();
    let outcome: "success" | "error" = "error";
    let errorCode: string | undefined;
    try {
      let response: Response;
      try {
        response = await fetch(url.origin + "/api/embed", {
          method:"POST",redirect:"error",signal:AbortSignal.timeout(boundedAiTimeout(this.timeoutMs)),
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({model:this.model,input:[...texts],truncate:false})
        });
      } catch (error) {
        if (error instanceof Error && ["AbortError","TimeoutError"].includes(error.name)) throw new AiProviderError("AI_TIMEOUT");
        throw new AiProviderError("AI_NETWORK_FAILURE");
      }
      if (!response.ok) throw new AiProviderError(response.status===404?"AI_INVALID_CONFIG":
        response.status===429?"AI_RATE_LIMITED":response.status===401||response.status===403?"AI_AUTH_FAILED":"AI_PROVIDER_UNAVAILABLE");
      let body: unknown;
      try { body = await response.json(); } catch { throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT"); }
      const embeddings = (body as {embeddings?:unknown})?.embeddings;
      if (!Array.isArray(embeddings) || embeddings.length !== texts.length) throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT");
      const vectors = embeddings.map(vector=>validateVector(vector));
      outcome="success";
      return {vectors,model:this.model,version:"ollama-api-embed-v1",dimensions:EMBEDDING_DIMENSIONS};
    } catch (error) {
      errorCode=error instanceof AiProviderError?error.code:"AI_PROVIDER_UNAVAILABLE";
      throw error instanceof AiProviderError?error:new AiProviderError("AI_PROVIDER_UNAVAILABLE");
    } finally {
      try { logInference({provider:"ollama",model:this.model,purpose,latencyMs:Date.now()-started,
        outcome,errorCode,repairCount:0}); } catch { /* Metrics are best effort. */ }
    }
  }
}
