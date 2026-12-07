# SkillTwin RAG mentor — Phase 3 vertical slice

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

The [embedding provider](../../lib/rag/embedding.ts) calls only a loopback Ollama `/api/embed`, with redirects rejected, bounded timeout, batch cap of 16, text cap, and finite 768-value vector validation. Model selection is explicit via `RAG_EMBED_MODEL`; changing the model creates a separate model/version embedding key and requires re-ingestion. The [retrieval service](../../lib/rag/retrieval.ts) normalizes queries, retrieves at most ten candidates, filters below a configurable minimum similarity (default 0.55), deduplicates, and caps answer context at five chunks / 3,200 characters. No-match returns an explicit insufficient-context result. These values are initial guardrails, **not** calibrated relevance thresholds.

The [mentor service](../../lib/rag/mentor.ts) reads only the authenticated user's skill, latest assessment weaknesses, and active target role. It supplies those facts and bounded passages to the existing provider-independent [AI gateway](../../lib/ai/gateway.ts). The model must return a strict JSON shape, including retrieved chunk IDs. [Citation validation](../../lib/domain/rag-citations.ts) rejects invented, duplicate, or absent IDs; labels and URLs come from retrieved server records, never model text. Historical chat re-hydration resolves known document IDs from the built-in corpus. The mentor's personalization sentence is assembled deterministically from scoped DB fields, rather than accepting the model's version as a proficiency claim. The model cannot write learner state or create actions. A read-context, retrieval, provider, schema, or citation failure yields a non-mutating unavailable/insufficient reply. Retrieval passages and questions are treated as untrusted prompt data; semantic grounding still requires human evaluation.

## Isolated setup

1. Use a **verified isolated local Supabase/Postgres instance** with pgvector available. Do not apply migration 0033 to production as part of this phase. No isolated DB was available here, so migration execution and live RLS/user-isolation tests remain blocked.
2. Explicitly configure local `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and a loopback `SUPABASE_DB_URL`; never copy production values into local tests. Apply migrations through the project's normal isolated migration workflow. The ingestion command separately refuses non-loopback database URLs and requires `RAG_INGEST_ISOLATED=YES`.
3. Install a local Ollama embedding model that returns exactly 768 dimensions; set `RAG_EMBED_MODEL` to its installed name. The installed models seen during this phase were generation models; no embedding model was installed or downloaded.
4. Run `RAG_INGEST_ISOLATED=YES npm run rag:ingest:isolated` only after verifying the database is isolated. Re-running should report zero changed chunks when model and content are unchanged. No ingestion was run here.
5. Set `AI_PROVIDER=ollama`, an installed `OLLAMA_MODEL`, and `SKILLTWIN_RAG_MENTOR_ENABLED=true` to keep both embedding and generation local. Alternatively, explicitly select Gemini through the existing gateway with the understanding that the learner question, selected learner context, and retrieved passages will be sent to Gemini. Do not enable the feature before migration and ingestion verification.
6. In Enhanced Ask SkillTwin, ask “Explain SQL joins” and inspect the cited learning references. Standard mode and mutation requests retain their previous behavior.

## Evaluation and current results

[`rag-evaluation.json`](../../tests/fixtures/rag-evaluation.json) contains 20 manually labeled educational questions with expected document IDs, covering four skills and multiple formulations. `node --import tsx scripts/rag-evaluate-offline.mjs` is a transparent **lexical diagnostic**, not semantic RAG evaluation: **16/20 recall@1; 20/20 recall@3** on the frozen set. It ranks by token overlap against the 16 built-in documents. It does not exercise embeddings, pgvector, answer quality, citation faithfulness, latency, or learner personalization. Those measures remain **unmeasured** until a local embedding model and isolated DB are available. Do not use the lexical numbers as a claim of semantic retrieval accuracy.

Focused mocked tests cover deterministic chunking, corpus provenance, retrieval limits, citation forgery rejection, learner-context scoping, no-state-write response shape, intent priority, loopback endpoint/redirect policy, vector dimension validation, and ingestion refusal. Full offline suite: **270 passed, 0 failed, 0 skipped** after the ingestion safety tests were added. Core typecheck, core tests (20/20), contract QA (33 migrations), full typecheck, and Next production build passed using non-routable Supabase build placeholders. The build had no errors. No live authenticated DB/RLS, migration application, ingestion idempotence, Ollama embedding call, end-to-end UI, or semantic-answer quality test was performed.

## Known limits and follow-up

- **P1:** Verify migration SQL, pgvector extension schema, RLS, two-user isolation, ingestion idempotence, and exact search on an isolated Supabase instance before enabling the flag.
- **P1:** Install and pin a 768-dimensional local embedding model, then record model digest, semantic recall@1/@3, no-answer precision, citation faithfulness, and latency on the frozen 20-question set. Refine the 0.55 threshold with evidence, not guesswork.
- **P1:** Human-review mentor answers for prompt injection, unsupported educational claims, and false personalization. Citation IDs prove passage selection, not sentence-level factual entailment.
- **P2:** The 16-document corpus is intentionally narrow; expand only after copyright/provenance review and evaluation. The UI currently links to external further reading; the original SkillTwin explanation is stored server-side, not a public document page.
- **P2:** This small corpus uses exact vector search and an indexed model/version filter; measure before introducing HNSW/IVFFlat or an approximate retrieval tier.
