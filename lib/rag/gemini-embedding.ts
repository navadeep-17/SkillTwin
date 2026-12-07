import "server-only";
import { AiProviderError, boundedAiTimeout } from "@/lib/ai/errors";
import { logInference } from "@/lib/ai/metrics";
import { EMBEDDING_DIMENSIONS, validateVector, type EmbeddingBatch, type EmbeddingProvider } from "@/lib/rag/embedding";

/** Stable text-only model; retrieval task types and 768-D L2 normalization are intentional. */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly model = process.env.GEMINI_EMBED_MODEL?.trim() ?? "",
    private readonly key = process.env.GEMINI_API_KEY?.trim() ?? "",
    private readonly timeoutMs = Number(process.env.AI_TIMEOUT_MS || 30000)) {}

  async embed(texts: readonly string[], purpose: "rag_document_embedding" | "rag_query_embedding"): Promise<EmbeddingBatch> {
    if (process.env.AI_PROVIDER === "ollama") throw new AiProviderError("AI_INVALID_CONFIG");
    if (this.model !== "gemini-embedding-001" || !this.key || !texts.length || texts.length > 16
      || texts.some(text => !text.trim() || text.length > 4000)) throw new AiProviderError("AI_INVALID_CONFIG");
    const started = Date.now();
    let outcome: "success" | "error" = "error";
    let errorCode: string | undefined;
    try {
      const vectors: number[][] = [];
      for (const text of texts) {
        let response: Response;
        try {
          response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent`, {
            method:"POST", redirect:"error", signal:AbortSignal.timeout(boundedAiTimeout(this.timeoutMs)),
            headers:{"Content-Type":"application/json","x-goog-api-key":this.key},
            body:JSON.stringify({model:`models/${this.model}`,content:{parts:[{text}]},
              taskType:purpose === "rag_query_embedding" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
              outputDimensionality:EMBEDDING_DIMENSIONS})
          });
        } catch (error) {
          throw new AiProviderError(error instanceof Error && ["AbortError","TimeoutError"].includes(error.name)
            ? "AI_TIMEOUT" : "AI_NETWORK_FAILURE");
        }
        if (!response.ok) throw new AiProviderError(response.status === 429 ? "AI_RATE_LIMITED"
          : [401,403].includes(response.status) ? "AI_AUTH_FAILED" : "AI_PROVIDER_UNAVAILABLE");
        let body: unknown;
        try { body = await response.json(); } catch { throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT"); }
        const vector = validateVector((body as {embedding?:{values?:unknown}})?.embedding?.values);
        const norm = Math.hypot(...vector);
        if (!Number.isFinite(norm) || norm === 0) throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT");
        vectors.push(vector.map(value => value / norm));
      }
      outcome = "success";
      return {vectors,model:this.model,version:"gemini-embedding-001-768-l2-v1",dimensions:EMBEDDING_DIMENSIONS};
    } catch (error) {
      errorCode = error instanceof AiProviderError ? error.code : "AI_PROVIDER_UNAVAILABLE";
      throw error instanceof AiProviderError ? error : new AiProviderError("AI_PROVIDER_UNAVAILABLE");
    } finally {
      try { logInference({provider:"gemini",model:this.model,purpose,latencyMs:Date.now()-started,
        outcome,errorCode,repairCount:0}); } catch { /* Telemetry is best effort. */ }
    }
  }
}
