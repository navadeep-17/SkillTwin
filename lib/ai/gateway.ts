import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { getGeminiStructuredClient } from "@/lib/ai/gemini-interactions";
import { AiProviderError, boundedAiTimeout, classifyAiError } from "@/lib/ai/errors";
import type { InferenceTelemetry, StructuredGenerationInput } from "@/lib/ai/types";
import { logInference } from "@/lib/ai/metrics";

export class AiGateway {
  constructor(private readonly telemetry: InferenceTelemetry = logInference) {}

  async generateJson<T>(input: StructuredGenerationInput<T>): Promise<T | null> {
    let env: ReturnType<typeof getServerEnv>;
    try { env = getServerEnv(); }
    catch { throw new AiProviderError("AI_INVALID_CONFIG"); }
    if (env.AI_PROVIDER !== "gemini") throw new AiProviderError("AI_PROVIDER_UNSUPPORTED");
    const provider = "gemini";
    const model = env.GEMINI_MODEL;
    const started = Date.now();
    let repairCount = 0;
    let outcome: "success" | "unconfigured" | "error" = "error";
    let errorCode: string | undefined;
    try {
      const bounded = { ...input, timeoutMs: boundedAiTimeout(input.timeoutMs ?? env.AI_TIMEOUT_MS) };
      const value = await getGeminiStructuredClient().generateJson({
        ...bounded, onRepair: () => { repairCount += 1; }
      });
      outcome = value === null ? "unconfigured" : "success";
      return value;
    } catch (error) {
      errorCode = classifyAiError(error);
      throw error;
    } finally {
      // Deliberately omit prompts, raw responses, keys and user identifiers.
      try { this.telemetry({
        provider, model, purpose: input.purpose, latencyMs: Date.now() - started,
        outcome, errorCode, repairCount
      }); } catch { /* Telemetry must never change inference outcome. */ }
    }
  }
}

let gateway: AiGateway | null = null;
export function getAiGateway() {
  if (!gateway) gateway = new AiGateway();
  return gateway;
}
