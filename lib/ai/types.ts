import type { z } from "zod";

export type AiProviderName = "gemini" | "ollama";

export type StructuredGenerationInput<T> = {
  purpose: string;
  systemInstruction: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  validator: z.ZodType<T>;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

export type InferenceEvent = {
  provider: AiProviderName;
  model: string;
  purpose: string;
  latencyMs: number;
  outcome: "success" | "unconfigured" | "error";
  errorCode?: string;
  repairCount: number;
  inputTokens?: number;
  outputTokens?: number;
};

export type InferenceTelemetry = (event: InferenceEvent) => void;
