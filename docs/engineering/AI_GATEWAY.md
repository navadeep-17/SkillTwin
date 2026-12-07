# SkillTwin AI gateway — Phase 2

## Architecture and scope

Before Phase 2, feature services called `GeminiStructuredClient` directly. Its standard path used Gemini Interactions; Journey Chat had a dedicated low-latency Gemini GenerateContent selector. Now standard structured calls enter `AiGateway` (`lib/ai/gateway.ts`) and select Gemini or Ollama from **server-only** configuration. The Gemini client and its specialized selector remain intact. No AI output directly owns canonical learner state, scoring, evidence weighting or plan application.

`StructuredGenerationInput<T>` supplies a purpose identifier, system instruction, prompt, JSON schema, Zod validator, optional output-token limit and optional request timeout. The gateway selects the provider/model from administrator-controlled environment variables, validates output in the provider, and returns `T | null`. A `null` result still means Gemini is unconfigured. Ollama requires a model and throws a sanitized configuration error when absent. `AI_PROVIDER=openai` remains parseable for legacy environment compatibility but is explicitly unsupported for generation; it never silently falls back to Gemini.

## Supported workflows

| Workflow | Gemini | Ollama | Deterministic fallback |
|---|---|---|---|
| Resume semantic extraction | Interactions | Structured `/api/generate` | Catalog mapping remains |
| Constructed assessment evaluation | Interactions | Structured `/api/generate` | Existing rubric fallback remains |
| Custom role generation | Interactions | Structured `/api/generate` | No synthetic role fallback; sanitized failure |
| Project Defense review | Interactions | Structured `/api/generate` | No fabricated defense review |
| Project recommendations | Interactions | Structured `/api/generate` | Existing deterministic recommendations remain |
| Arena AI opponent | Interactions | Structured `/api/generate` | Existing SOLO fallback remains |
| Journey Chat read-tool selection | Dedicated Gemini GenerateContent | **Not routed to Ollama** | Deterministic read-tool selection in local-only mode |

The low-latency selector still uses `SKILLTWIN_READ_PLANNER_MODEL` (default `gemini-3.5-flash-lite`), its 9-second default deadline, JSON schema, Zod validation and bounded read-tool allowlist. Mutation confirmation is unchanged.

## Configuration and privacy

`AI_PROVIDER` defaults to `gemini`. `GEMINI_MODEL` remains `gemini-3.8-flash` by default; Gemini requires `GEMINI_API_KEY` for calls. `AI_TIMEOUT_MS` defaults to 30000 and is bounded to 100–120000 ms. `OLLAMA_MODEL` must name an installed model. `OLLAMA_BASE_URL` defaults to `http://127.0.0.1:11434`; the provider accepts only loopback HTTP hosts, no credentials, paths, queries or fragments, and fetch uses `redirect:"error"` so a local endpoint cannot redirect a request to a remote host. These values are never accepted from a browser request or model output. Do not expose Ollama publicly. Supabase configuration remains independently required by server startup.

There is **no cross-provider fallback**. In particular, local-only Ollama mode never transmits resume, assessment, project or learner text to Gemini, even if a Gemini key is present. Journey Chat uses deterministic read-tool selection in Ollama mode. Feature-specific deterministic fallbacks remain as before. Gemini requests keep `store:false` on Interactions. Ollama requests are non-streaming and use its JSON-schema `format` option. Every result is parsed and Zod-validated before reaching feature logic.

## Request, timeout, error and telemetry policy

The gateway chooses a provider from server config, invokes a bounded request, validates output, and emits one inference event. Gemini standard requests retain one schema-only repair retry. Both attempts share a single deadline; network/HTTP errors do not trigger repair. The specialized selector has no repair retry. Ollama has no retry. Per-call timeouts override the default, so Arena's existing 7-second limit remains. No paid or live call is needed for offline tests.

Error surfaces contain stable codes/status categories only. HTTP bodies are never included in thrown errors or logs. Invalid JSON/Zod repair issues use fixed safe labels, not raw model output or learner text. The gateway classifies timeout, network failure, rate limiting, auth failure, provider unavailable, invalid structured output, invalid configuration and unsupported provider. Legacy Gemini error prefixes needed by existing consumers are retained with sanitized suffixes.

Telemetry is a small injectable callback for gateway calls. The dedicated read-tool selector emits the same structured event at its orchestration boundary. The default writes an `ai.inference` event containing provider, model, fixed feature purpose, elapsed milliseconds, outcome, safe error code, and repair count. Input/output token counts are emitted only when Ollama returns them; no counts or monetary cost are invented for Gemini. Prompts, raw responses, API keys, headers and user identifiers are omitted. Gateway telemetry failure cannot change the inference outcome. There are no new tables or external monitoring dependencies.

## Verification and limitations

Run `node --conditions=react-server --import tsx --test tests/ai-gateway.test.mjs` for mocked provider tests; `react-server` resolves the explicit `server-only` marker in standalone Node. Then run the full offline suite with the same condition and loader, the core tests, contract QA, typechecks, and a build with explicit non-routable Supabase placeholders. The mocked tests establish protocol construction and local privacy rules. One synthetic local `qwen3.5:4b` smoke request returned validated JSON; it does **not** establish broad model/schema reliability. Paid Gemini compatibility, authenticated DB tests, calibration and load measurements remain separate gates.

Future RAG should supply user-scoped, cited retrieval context to the read-only mentor through the same gateway; retrieved text is untrusted data and must not directly modify canonical learner state. No RAG, embeddings, pgvector or database migration is included here.
