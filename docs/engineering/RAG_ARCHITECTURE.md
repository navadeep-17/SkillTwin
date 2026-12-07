# SkillTwin RAG mentor — Gemini-first vertical slice

## Scope and trust boundaries

The optional read-only mentor extends Enhanced Ask SkillTwin. It does **not** change skill evidence, capability, scoring, assessment results, gaps, or roadmap state. The existing authenticated chat route, thread ownership checks, mutation intent classifier, confirmation-gated action proposals, and Sparks reservation/refund path remain authoritative. `SKILLTWIN_RAG_MENTOR_ENABLED=false` is the default. A successful enhanced mentor answer is metered; insufficient, unavailable, and deterministic fallbacks are not.

The pilot corpus is 16 original SkillTwin educational explanations, four each for Python, SQL, JavaScript, and REST APIs, in [`rag-knowledge.ts`](../../lib/domain/rag-knowledge.ts). Each record has a stable ID, skill slug, title, section, version, attribution, content license, and a further-reading URL. The URLs are **not** asserted as the source of copied text. No resume, learner profile, or private document is indexed. Review and license-check any future imported content before adding it.

```
curated documents → deterministic checksum/chunks → local Ollama 768-D embeddings
                  → server-owned pgvector tables → bounded, skill-filtered retrieval
authenticated learner → user_id-scoped skill / outcome / goal reads ────────┐
retrieved chunks + learner context → existing AI gateway → Zod answer schema ├→ verified IDs / trusted links → chat history
                                                       canonical state ───────┘  (read only)
```

The [migration](../../supabase/migrations/0033_rag_knowledge_pgvector.sql) creates `knowledge_documents`, `knowledge_chunks`, and `knowledge_embeddings`. RLS is enabled; `anon` and `authenticated` grants are revoked and no client policies exist. Only the server Postgres role ingests or searches. Search is exact cosine-distance ordering for the small pilot (no approximate index). It filters by embedding model, version, 768 dimensions, optional canonical skill slug, and matching document checksum, so stale chunks from a changed document are ineligible. Document/chunk checksums and stable IDs make repeated ingestion idempotent. The migration has **not** been applied to any database in this work environment.

The default [Gemini embedding provider](../../lib/rag/gemini-embedding.ts) uses the stable text-only `gemini-embedding-001` model via Google's `embedContent` REST API. It requests 768 dimensions, uses `RETRIEVAL_DOCUMENT` for chunks and `RETRIEVAL_QUERY` for questions, validates finite values, and L2-normalizes reduced-dimensional output per [Google's embedding guidance](https://ai.google.dev/gemini-api/docs/embeddings). The embedding model is independent of the generation model. A strict model allowlist and model/version search filter prevent incompatible vector spaces from mixing. Requests have bounded timeouts, disabled redirects, and sanitized errors. Only the learner's question is embedded; resumes and profile context are never embedding input. Optional [Ollama embeddings](../../lib/rag/embedding.ts) remain loopback-only when `AI_PROVIDER=ollama`; this mode never silently uses Gemini. The [retrieval service](../../lib/rag/retrieval.ts) normalizes queries, retrieves at most ten candidates, filters below a configurable minimum similarity (default 0.55), deduplicates, and caps answer context at five chunks / 3,200 characters. No-match returns an explicit insufficient-context result. These values are initial guardrails, **not** calibrated relevance thresholds.

The [mentor service](../../lib/rag/mentor.ts) reads only the authenticated user's skill, latest assessment weaknesses, and active target role. It supplies those facts and bounded passages to the existing provider-independent [AI gateway](../../lib/ai/gateway.ts). The model must return a strict JSON shape, including retrieved chunk IDs. [Citation validation](../../lib/domain/rag-citations.ts) rejects invented, duplicate, or absent IDs; labels and URLs come from retrieved server records, never model text. Historical chat re-hydration resolves known document IDs from the built-in corpus. The mentor's personalization sentence is assembled deterministically from scoped DB fields, rather than accepting the model's version as a proficiency claim. The model cannot write learner state or create actions. A read-context, retrieval, provider, schema, or citation failure yields a non-mutating unavailable/insufficient reply. Retrieval passages and questions are treated as untrusted prompt data; semantic grounding still requires human evaluation.

## Isolated setup

1. Use a **verified isolated development Supabase project** with pgvector available; Docker is not required. Do not apply migration 0033 to production as part of this phase. No isolated DB credentials were available here, so migration execution and live RLS/user-isolation tests remain blocked.
2. Explicitly configure the development `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_DB_URL`. Apply preceding migrations and 0033 to that project through the normal migration workflow. Never use production values for local tests.
3. Set `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL` for generation, and `GEMINI_EMBED_MODEL=gemini-embedding-001` for embeddings. No Ollama or local models are required. Do not run paid API calls without approval.
4. Only after verifying the database is non-production, run ingestion with `RAG_INGEST_ISOLATED=YES`. For a remote development project also set `RAG_INGEST_ALLOW_REMOTE_DEV=YES` and `RAG_INGEST_EXPECTED_HOST` to the **exact** host in its database URL. The script refuses unacknowledged remote hosts and production mode. Re-run to check idempotency. No ingestion was run here.
5. Enable `SKILLTWIN_RAG_MENTOR_ENABLED=true` only after migration, ingestion, and authenticated verification. Optional local-only mode remains available with `AI_PROVIDER=ollama`, installed generation and embedding models, and the existing loopback-only restrictions.
6. In Enhanced Ask SkillTwin, ask “Explain SQL joins” and inspect the cited learning references. Standard mode and mutation requests retain their previous behavior.

## Evaluation and current results

[`rag-evaluation.json`](../../tests/fixtures/rag-evaluation.json) contains 20 manually labeled educational questions with expected document IDs, covering four skills and multiple formulations. `node --import tsx scripts/rag-evaluate-offline.mjs` is a transparent **lexical diagnostic**, not semantic RAG evaluation: **16/20 recall@1; 20/20 recall@3** on the frozen set. It ranks by token overlap against the 16 built-in documents. It does not exercise embeddings, pgvector, answer quality, citation faithfulness, latency, or learner personalization. Those measures remain **unmeasured** until a local embedding model and isolated DB are available. Do not use the lexical numbers as a claim of semantic retrieval accuracy.

Focused mocked tests cover deterministic chunking, corpus provenance, retrieval limits, citation forgery rejection, learner-context scoping, no-state-write response shape, intent priority, provider selection, Gemini request shape/normalization, loopback endpoint/redirect policy, vector dimension validation, and ingestion refusal. Full offline suite: **273 passed, 0 failed, 0 skipped**. Core typecheck, core tests (20/20), contract QA (33 migrations), full typecheck, and Next production build passed using non-routable Supabase build placeholders. The build had no errors. No live authenticated DB/RLS, migration application, ingestion idempotence, Gemini API request, end-to-end UI, or semantic-answer quality test was performed.

## Known limits and follow-up

- **P1:** Verify migration SQL, pgvector extension schema, RLS, two-user isolation, ingestion idempotence, and exact search on an isolated Supabase instance before enabling the flag.
- **P1:** After isolated Gemini ingestion, record semantic Hit Rate@K, Recall@K, MRR, out-of-scope rejection, citation validity, and latency on the frozen 20-question set. Refine the 0.55 threshold with evidence, not guesswork.
- **P1:** Human-review mentor answers for prompt injection, unsupported educational claims, and false personalization. Citation IDs prove passage selection, not sentence-level factual entailment.
- **P2:** The 16-document corpus is intentionally narrow; expand only after copyright/provenance review and evaluation. The UI currently links to external further reading; the original SkillTwin explanation is stored server-side, not a public document page.
- **P2:** This small corpus uses exact vector search and an indexed model/version filter; measure before introducing HNSW/IVFFlat or an approximate retrieval tier.
