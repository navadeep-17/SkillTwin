import { z } from "zod";

export type AiErrorCode =
  | "AI_TIMEOUT" | "AI_NETWORK_FAILURE" | "AI_RATE_LIMITED"
  | "AI_AUTH_FAILED" | "AI_PROVIDER_UNAVAILABLE" | "AI_INVALID_STRUCTURED_OUTPUT"
  | "AI_INVALID_CONFIG" | "AI_PROVIDER_UNSUPPORTED";

export class AiProviderError extends Error {
  constructor(readonly code: AiErrorCode) {
    super(code);
    this.name = "AiProviderError";
  }
}

export function boundedAiTimeout(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new AiProviderError("AI_INVALID_CONFIG");
  return Math.min(120000, Math.max(100, Math.floor(value)));
}

export function classifyAiError(error: unknown): AiErrorCode {
  if (error instanceof AiProviderError) return error.code;
  if (error instanceof SyntaxError || error instanceof z.ZodError) return "AI_INVALID_STRUCTURED_OUTPUT";
  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError" || /TIMEOUT/.test(error.message)) return "AI_TIMEOUT";
    if (/RATE_LIMITED|:429:/.test(error.message)) return "AI_RATE_LIMITED";
    if (/API_KEY_MISSING|READ_PLANNER_MODEL_INVALID|:40[13]:/.test(error.message)) return "AI_AUTH_FAILED";
    if (/:404:/.test(error.message)) return "AI_INVALID_CONFIG";
    if (/INVALID_STRUCTURED_OUTPUT|EMPTY_OUTPUT/.test(error.message)) return "AI_INVALID_STRUCTURED_OUTPUT";
    if (/NETWORK_FAILURE/.test(error.message)) return "AI_NETWORK_FAILURE";
  }
  return "AI_PROVIDER_UNAVAILABLE";
}

export function classifyHttpStatus(status: number): AiErrorCode {
  if (status === 401 || status === 403) return "AI_AUTH_FAILED";
  if (status === 429) return "AI_RATE_LIMITED";
  return "AI_PROVIDER_UNAVAILABLE";
}
