# SkillTwin engineering baseline — 2026-12-07

## Executive summary

Phase 1B established a reproducible **offline** baseline on `improvement/resume-ready-foundation` at `91ab95d4a3218bc9f605aa44a2d460642105f1ef`. Required checks and all 40 offline test files pass under Node 22.23.5 (248 test cases, no failures or skips). The production Supabase fallback was removed; missing configuration now fails validation, and middleware uses the same validation as server/browser clients. An isolated database was not available, so authenticated database acceptance and runtime performance remain unverified. This is **not** a production release certification.

## Repository and environment

- Local repository: `/Users/navadeep/Documents/Projects/SkillTwin`; branch `improvement/resume-ready-foundation`, HEAD `91ab95d4a3218bc9f605aa44a2d460642105f1ef`. Before branching, Git status showed only the prior untracked audit document; no staged changes. No remote fetch or main mutation was performed.
- Git 2.54.0 and npm 11.21.3 work outside the sandbox. Globally available Node is 26.14.0, **not** the package-required 22.x; a temporary Node 22.23.5 runtime was used for all requested checks. `package-lock.json` was absent and not ignored; `npm install --ignore-scripts` created it and `npm ci --ignore-scripts` verified it. No `.env`/`.env.local` was present. No credentials were inspected or printed.
- `lib/config/env.ts` now requires explicit Supabase URL/key. Build used `https://example.invalid` and a non-secret placeholder key; no database URL was supplied. Transactional writes still require explicit `SUPABASE_DB_URL`. Do not run authenticated or write-based scripts until a disposable database, local/staging URL/keys, and test accounts are verified. Do not run `db:reset`, `db:push`, release smoke, or staging QA against unknown targets.

## Architecture and feature status

Next.js App Router UI/API (`app/`, 54 API route files) authenticates with Supabase Auth; services (`lib/services/`) orchestrate domain modules (`lib/domain/`) and PostgreSQL repositories (`lib/repositories/postgres/`); 32 migrations define tables, RLS and policies. Gemini is an optional proposal/interpretation layer. Canonical evidence, estimates, gaps, outcomes and plans remain deterministic server-side state.

| Lifecycle stage | Observed implementation | Status / boundary |
|---|---|---|
| Auth/onboarding | `requireUser()` calls Supabase `auth.getUser`; goal and profile routes use authenticated user ID | Implemented; live isolation unverified |
| Resume ingestion | PDF upload validates MIME, size, signature and SHA-256; analysis downloads storage object, parses, segments, maps catalog skills, optionally merges semantic extraction | Implemented; OCR-limited; Gemini optional |
| Evidence and learner model | `EvidenceEngine.ingestBatch` normalizes candidates, inserts idempotently, locks skill snapshots, estimates skill, writes history/events transactionally | Implemented; estimator validity not independently calibrated |
| Gap and initial roadmap | `GapAnalysisService` loads role version and user skill state; `InitialPlanService` uses deterministic planner/resources | Implemented; DB-backed acceptance unverified |
| Assessment/evaluation | Bank-backed mixed questions; MCQ deterministic; constructed answer has Gemini/fallback; attempts have idempotency keys and uniqueness | Implemented; concurrency/live behavior unverified |
| Outcome → SkillDelta → gap | Completion selects scoring, commits evidence, recomputes gaps and considers replan | Implemented; A2 is **off by default** via `SKILLTWIN_SCORING_A2_ENABLED` |
| PlanDiff | Replanner proposes future plan operations; apply path locks plan/diff and validates operation constraints | Implemented; full live atomicity unverified |
| Journey Chat/actions | Deterministic grounded response, optional Gemini read-plan; mutations create explicit proposals confirmed through authenticated route with baseline guard | Implemented; enhanced inference/config optional |
| A3 evidence verification | Read-only, bank-verified, user-scoped attempt projection; bounded latest 400 attempts | Experimental preview, **off by default** via `SKILLTWIN_EVIDENCE_A3_ENABLED`; does not replace A1 |
| Other product surfaces | Arena, Sparks, certifications, projects, job matching and role generation have routes/tests/migrations | Mixed implemented/feature-controlled; external credentials and live QA unverified |

Historical docs describe intended releases, not proof of current deployment. A2 scoring guardrails and A3 preview already exist; neither was reimplemented.

## Checks and measurable baseline

| Command | Actual result |
|---|---|
| `npm run typecheck:core` | PASS, 0 errors (Node 22) |
| `npm run test:core` | PASS, 20 tests, 0 failed/skipped (Node 22) |
| `npm run qa:contracts` | PASS; 32 migrations, 27 required files, 6 replan operations, 3 assessment types |
| `npm run typecheck` | PASS, 0 errors (Node 22) |
| `npm run build` | PASS with explicit non-routable Supabase placeholders; 32 static pages; three webpack cache serialization-size warnings |

**Offline suite:** `node --import tsx --test tests/*.test.mjs` ran all 40 test files after `test:core` compiled domain output: **248 passed, 0 failed, 0 skipped**. The 20 core tests are included in that 248; counting command executions gives 268 passing test executions. New environment regression tests: 3 passed. Build and typecheck: 0 errors. No coverage instrumentation or runtime performance benchmark was run; build compile time was 6.1s in this environment and is not a stable benchmark. `npm audit` reports 3 vulnerabilities (1 moderate, 2 high): Next's nested PostCSS and Zod; suggested fixes are major upgrades, so none were applied blindly. CI now uses `npm ci`, includes the environment regression test, and supplies non-routable placeholders only to build.

## Findings (confirmed versus risk)

| Priority | Finding | Evidence / impact |
|---|---|---|
| **P0 resolved** | Production Supabase project fallback (**confirmed configuration bug**) | `lib/config/env.ts` now requires URL/key; middleware, server and browser use the same parser. Three regression tests cover missing, partial and explicit configuration. |
| **P1 resolved** | Reproducible offline baseline (**former blocker**) | Lockfile generated, `npm ci` verified, dedicated branch created, all requested checks and offline tests passed under Node 22. |
| **P1** | Dependency audit findings (**confirmed**) | `npm audit` reports Next/PostCSS and Zod issues (1 moderate, 2 high); major-version fixes require focused compatibility review. |
| **P1 resolved in Phase 2** | Raw Gemini HTTP failure body in errors | Interactions HTTP errors now expose status and fixed category only; structured-output issues use fixed labels, not learner content. |
| **P1 resolved in Phase 2** | Missing Gemini request deadline | Standard calls use a bounded default deadline and share it across the existing single repair attempt. The dedicated low-latency selector retains its 9-second default. |
| **P1** | Assessment completion has a cross-request gap between outcome insert and evidence commitment (**suspected race**) | `complete()` checks `evidence_batch_result` before later outcome upsert and evidence ingestion. Idempotent evidence keys mitigate duplication; DB concurrency test needed to establish user-visible failure. Do not alter scoring without proof. |
| **P2 resolved** | No pinned dependency graph | `package-lock.json` generated and CI switched to `npm ci`. |
| **P2** | A2/A3 external validity is unmeasured (**known evaluation gap**) | Existing tests use synthetic fixtures and guardrail invariants; they do not establish hiring-readiness calibration. |
| **P2** | DB and API isolation only source-inspected (**verification gap**) | RLS policies and user-ID scoped queries exist, but no isolated DB or two-user authenticated test ran. |

No cross-user leak, duplicate assessment submission, invalid PlanDiff application, or incorrect canonical score was confirmed from this audit. Existing idempotency, transaction, row lock and RLS mechanisms address these risks but need live verification.

## AI architecture and future integration points

Phase 2 routes standard structured proposals through `lib/ai/gateway.ts`, selecting Gemini or local-only Ollama from server configuration. The existing Gemini Interactions implementation remains, including `store:false`, low temperature, JSON schema, Zod validation, one repair attempt and null on missing key. Journey Chat's dedicated GenerateContent selector is Gemini-only and uses deterministic read-tool selection when Ollama is selected. Lightweight metadata-only inference events are now emitted; no database table was added. See `docs/engineering/AI_GATEWAY.md` for exact workflow coverage, privacy and error policies.

1. **Provider-independent gateway and Ollama:** implemented in Phase 2 for standard structured proposals; mocked tests and one synthetic local smoke request passed. Live Gemini compatibility remains untested without paid API use.
3. **pgvector:** add an isolated, versioned embedding/index migration only after staging DB verification; keep vector results as retrieval evidence, never canonical skill state.
4. **RAG mentor:** integrate retrieval into read-only Journey Chat context, with user-scoped document filters, citations and deterministic response fallback; no direct state writes from retrieved/model text.
5. **Evaluation:** build frozen anonymized fixtures and expert-labeled A2/A3 samples, record model/prompt/schema versions, latency, invalid-JSON and fallback rates; compare against deterministic baselines and report uncertainty.

## Changes, debt and one-week sequence

Phase 1B changes: explicit env validation, consistent middleware behavior, three regression tests, lockfile/CI reproducibility, and local setup guidance. No migrations, scoring/evidence changes, or production infrastructure changes.

1. **P1:** Provision isolated Supabase, verify migrations/RLS/two-user access, duplicate submissions and concurrent completion/replan behavior.
2. **P1:** Review audited Next/PostCSS and Zod advisories and compatible fixes; do not force major upgrades without tests.
3. **P1:** Continue provider reliability evaluation with live non-production Gemini QA and representative local-model fixtures; no scoring or evidence semantics change is justified by transport tests alone.
4. **P2:** Collect reproducible benchmark and expert-labeled evaluation evidence before changing scoring, evidence semantics or enabling A2/A3.

## Phase 2 offline verification addendum

Checkpoint commit: `1f708a86c2aa22f8f77fb597bde829fcb3221d93` (`fix: establish safe and reproducible engineering baseline`). Phase 2 changes remain uncommitted. Node 22.23.5: `typecheck:core`, `test:core` (20/20), `qa:contracts`, `typecheck`, and production build with explicit non-routable Supabase placeholders all passed. The full 41-file offline suite passed **257/257**, 0 failed, 0 skipped, versus Phase 1B's 248. An initial build emitted three webpack cache serialization-size warnings; the final cached build emitted none. No TypeScript/build errors were observed. Ollama 0.40.19 was available locally with an installed `qwen3.5:4b` model; one synthetic gateway request returned validated `{ "answer": "OK" }`. That single observation is not a latency benchmark or broad model-compatibility claim. No paid Gemini call or authenticated database test was performed.
