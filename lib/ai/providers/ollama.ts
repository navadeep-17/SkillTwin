import "server-only";
import type { StructuredGenerationInput } from "@/lib/ai/types";
import { AiProviderError, boundedAiTimeout, classifyHttpStatus } from "@/lib/ai/errors";

export function ollamaEndpoint(raw: string): string {
  let url: URL;
  try { url = new URL(raw); } catch { throw new AiProviderError("AI_INVALID_CONFIG"); }
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new AiProviderError("AI_INVALID_CONFIG");
  }
  return url.origin + "/api/generate";
}

type OllamaResponse = { response?: unknown; prompt_eval_count?: unknown; eval_count?: unknown };
export class OllamaStructuredClient {
  constructor(private readonly baseUrl: string, private readonly model: string) {}

  async generateJson<T>(input: StructuredGenerationInput<T>, onUsage?: (inputTokens?: number, outputTokens?: number) => void): Promise<T> {
    if (!this.model.trim()) throw new AiProviderError("AI_INVALID_CONFIG");
    const endpoint = ollamaEndpoint(this.baseUrl);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(boundedAiTimeout(input.timeoutMs ?? 30000)),
        body: JSON.stringify({
          model: this.model,
          system: input.systemInstruction,
          prompt: input.prompt,
          stream: false,
          format: input.jsonSchema,
          options: { num_predict: input.maxOutputTokens ?? 2500 }
        })
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new AiProviderError("AI_TIMEOUT");
      throw new AiProviderError("AI_NETWORK_FAILURE");
    }
    if (!response.ok) {
      // Status is sufficient; never surface the response body or echoed prompt.
      if (response.status === 404) throw new AiProviderError("AI_INVALID_CONFIG");
      throw new AiProviderError(classifyHttpStatus(response.status));
    }
    let body: OllamaResponse;
    try { body = await response.json() as OllamaResponse; }
    catch { throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT"); }
    if (typeof body.response !== "string") throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT");
    let parsed: unknown;
    try { parsed = JSON.parse(body.response); }
    catch { throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT"); }
    const validated = input.validator.safeParse(parsed);
    if (!validated.success) throw new AiProviderError("AI_INVALID_STRUCTURED_OUTPUT");
    const inputTokens = typeof body.prompt_eval_count === "number" ? body.prompt_eval_count : undefined;
    const outputTokens = typeof body.eval_count === "number" ? body.eval_count : undefined;
    onUsage?.(inputTokens, outputTokens);
    return validated.data;
  }
}
