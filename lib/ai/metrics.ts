import type { InferenceTelemetry } from "@/lib/ai/types";

/** Fixed metadata only. Callers must never pass prompts, responses or user IDs. */
export const logInference: InferenceTelemetry = event => console.info("ai.inference", event);
