import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { getGeminiStructuredClient } from "@/lib/ai/gemini-interactions";
import { OllamaStructuredClient } from "@/lib/ai/providers/ollama";
import { AiProviderError, boundedAiTimeout, classifyAiError } from "@/lib/ai/errors";
import type { InferenceTelemetry, StructuredGenerationInput } from "@/lib/ai/types";
import { logInference } from "@/lib/ai/metrics";

export class AiGateway {
  constructor(private readonly telemetry: InferenceTelemetry = logInference) {}

  async generateJson<T>(input: StructuredGenerationInput<T>): Promise<T | null> {
    let env: ReturnType<typeof getServerEnv>;
    try { env = getServerEnv(); }
    catch { throw new AiProviderError("AI_INVALID_CONFIG"); }
    if (env.AI_PROVIDER === "openai") throw new AiProviderError("AI_PROVIDER_UNSUPPORTED");
    const provider = env.AI_PROVIDER;
    const model = provider === "gemini" ? env.GEMINI_MODEL : (env.OLLAMA_MODEL?.trim() ?? "");
    const started = Date.now();
    let repairCount = 0;
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    let outcome: "success" | "unconfigured" | "error" = "error";
    let errorCode: string | undefined;
    try {
      const bounded = { ...input, timeoutMs: boundedAiTimeout(input.timeoutMs ?? env.AI_TIMEOUT_MS) };
      let value: T | null;
      if (provider === "gemini") {
        value = await getGeminiStructuredClient().generateJson({
          ...bounded, onRepair: () => { repairCount += 1; }
        });
      } else {
        value = await new OllamaStructuredClient(env.OLLAMA_BASE_URL, model).generateJson(
          bounded, (i, o) => { inputTokens = i; outputTokens = o; }
        );
      }
      outcome = value === null ? "unconfigured" : "success";
      return value;
    } catch (error) {
      errorCode = classifyAiError(error);
      throw error;
    } finally {
      // Deliberately omit prompts, raw responses, keys and user identifiers.
      try { this.telemetry({
        provider, model, purpose: input.purpose, latencyMs: Date.now() - started,
        outcome, errorCode, repairCount, inputTokens, outputTokens
      }); } catch { /* Telemetry must never change inference outcome. */ }
    }
  }
}

let gateway: AiGateway | null = null;
export function getAiGateway() {
  if (!gateway) gateway = new AiGateway();
  return gateway;
}
