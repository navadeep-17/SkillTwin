import "server-only";
import { AiProviderError } from "@/lib/ai/errors";
import { GeminiEmbeddingProvider } from "@/lib/rag/gemini-embedding";
import type { EmbeddingProvider } from "@/lib/rag/embedding";

export function getEmbeddingProvider(): EmbeddingProvider {
  if (process.env.AI_PROVIDER === "ollama") throw new AiProviderError("AI_PROVIDER_UNSUPPORTED");
  if (!process.env.AI_PROVIDER || process.env.AI_PROVIDER === "gemini") return new GeminiEmbeddingProvider();
  throw new AiProviderError("AI_PROVIDER_UNSUPPORTED");
}
