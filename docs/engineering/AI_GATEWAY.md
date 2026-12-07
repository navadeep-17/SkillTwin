# SkillTwin structured AI gateway

Gemini is the only active inference provider. The server-only gateway in `lib/ai/gateway.ts` sends bounded structured generation requests through the Gemini Interactions client. The dedicated low-latency Journey Chat read-tool selector remains Gemini-specific and accepts only validated read-tool names. The gateway returns Zod-validated proposals or a documented fallback; deterministic application services alone own learner evidence, capability, scoring and roadmap mutations.

`AI_PROVIDER` defaults to `gemini`. Legacy values `ollama` and `openai` remain parseable only so existing local-only installations fail explicitly with `AI_PROVIDER_UNSUPPORTED`; neither value silently sends data to Gemini. Remove them from deployment configuration before choosing Gemini deliberately. `GEMINI_API_KEY`, `GEMINI_MODEL` and bounded `AI_TIMEOUT_MS` control generation. `GEMINI_EMBED_MODEL=gemini-embedding-001` independently controls the read-only RAG embedding path. No local inference software is required.

Structured output uses a JSON schema, Zod validation and one bounded schema-repair attempt. Errors are sanitized; provider HTTP bodies, prompts, learner text and keys are not logged. Telemetry contains only model/purpose, timing, outcome, error category and repair count. Gemini Interactions requests use `store:false`. No provider fallback occurs. Missing credentials preserve feature-specific deterministic fallbacks where they exist.

Arena AI, local Ollama generation/embedding, and live-job networking were retired from the active product during simplification. Historical database migrations and learner records remain untouched. RAG retrieval and citation guarantees are documented in [RAG_ARCHITECTURE.md](./RAG_ARCHITECTURE.md).
