# Product simplification — development branch

## Decision and inventory

The active product is the evidence-backed learner loop: profile evidence → canonical SkillTwin → career gap → roadmap → learning → assessment → committed evidence → adaptive roadmap. Gemini interprets and explains; deterministic services own canonical scores, evidence and plan changes. No database records or applied migrations were changed.

| Feature group | Decision | Dependency finding |
|---|---|---|
| Authentication, onboarding, resume/manual/project evidence, taxonomy, estimator, career goals/discovery, gap, roadmap, assessment, SkillDelta/PlanDiff, Challenge My Twin | **KEEP** | Core lifecycle and authenticated routes share domain services and migrations. |
| Project recommendations, Evidence Passport, progress, integrated LearnLens, Ask SkillTwin, agent action confirmation, Gemini RAG/citations | **KEEP** | Connected to current learner state; RAG remains feature-flagged and live DB/API verification is pending. |
| Arena 1v1 | **REMOVE** from active app | Dedicated routes, UI, domain type, AI service and tests had no assessment-engine imports; historical Arena migrations and records remain. |
| Standalone Chrome Focus extension | **REMOVE** from this repository's active presentation | Isolated extension package/workflow; historical Git commit retains source. No external browser-store listing was touched. |
| Live Jobicy/ATS matching and scheduler | **REMOVE** active network surface | Career discovery no longer fetches jobs; collection and recommendation routes, worker modules and schedule removed. Existing job tables/data remain. |
| Occupation Atlas and certification tracking | **DEFER** from navigation | Routes and histories retained for bookmarks; occupation mapping, career model and skill taxonomy data remain because discovery/role requirements and existing goals may depend on them. |
| Sparks wallet/referrals | **DEFER** promotion, **KEEP** metering | Wallet histories, reservation/refund services, flags and active endpoint billing are unchanged. Charging is off by default; a development demo can set `SKILLTWIN_SPARKS_CHARGING_ENABLED=false` without changing production. |
| Classic interface | **CONSOLIDATE** navigation around Orbit | Public classic switch removed; classic routes/components remain for compatibility and Orbit's shared secondary workspaces. |
| Orbit Lab and fictional preview pages | **DEFER** further removal | The clearly labeled public demo remains useful; multiple visual QA contracts and shared `orbit-lab.css` imports require a separately reviewed consolidation. The disconnected LearnLens preview page was removed; integrated lessons stay. |
| Local Ollama generation/embedding | **REMOVE** active implementations | Gateway remains for schema/timeout/telemetry; Gemini is the only active provider. Legacy `AI_PROVIDER=ollama` and `openai` values fail explicitly, never silently route to Gemini. |

## Dependency and navigation changes

Orbit has five primary areas: **Today, My Twin, Journey, Prove, Explore**. Ask SkillTwin remains in the global assistant/secondary menu. Projects, Project Defense, Evidence Passport, progress, practice, activity and settings remain accessible there. Arena, Sparks wallet, certification, Occupation Atlas and Classic switch are no longer promoted. Retained certification/occupation routes are intentional compatibility surfaces, not new primary features. Career discovery and comparison remain; only live job fetching and Atlas promotion were removed.

`@tanstack/react-query` had no imports outside the package manifests and was removed from `package.json` and `package-lock.json` together. React Flow remains used by My Twin; PDF.js remains used for resume parsing; Supabase/Postgres clients, Zod, Next/React, Lucide and Tailwind remain active. No other dependency was removed without a confirmed unused-import finding. `npm ci` successfully installed 437 packages and reported three existing advisories (one moderate, two high); no forced major upgrade was made.

Retired workflows: `.github/workflows/focus-demo.yml` and `.github/workflows/collect-company-jobs.yml`. Core CI and the isolated migration rehearsal remain. The latter operates only on disposable local Supabase when triggered; no migration reset or database write was run during this cleanup. Existing migration files, knowledge-base documents, assessment banks, learner histories, wallets, referrals and evidence were preserved. Historical Arena and live-job tables are intentionally retained in the schema.

## Files, tests and reproducibility

Before cleanup, the checkpoint contained **496 tracked files**, **273 passing offline cases**, and 33 migrations. The simplified tree has **453 tracked files** after adding this report and a focused regression file; **45 files were removed** and **2 added**. The removed files are the isolated Arena UI/routes/service/domain/tests, Focus extension and dedicated docs/workflow, live-job UI/routes/worker/domain/tests/workflow, standalone LearnLens preview, Ollama provider, and Ollama-only embedding test. No shared CSS, project evidence, skill taxonomy, or migration file was deleted. See the Git diff for the exact path inventory.

Removed test files and prior case counts: `arena-duel.test.mjs` (7), `arena-ai-fallback.test.mjs` (6), `live-job-matching.test.mjs` (6), `ats-job-collector.test.mjs` (8), `rag-embedding.test.mjs` (3). The gateway test was narrowed from 10 to 4 cases, removing 6 Ollama-specific checks while retaining Gemini structured output, repair, timeout/error sanitization, and old local-only fail-closed behavior. Total retired cases: **36**. Three new `product-simplification.test.mjs` checks cover navigation, retired entry points with historical migration preservation, and no legacy local-to-Gemini fallback. Existing certification and Orbit tests were updated to assert the intentional navigation change while retaining their authorization/data checks.

Node.js 22 verification: `npm ci`, `npm run typecheck:core`, `npm run test:core` (**20/20**), `npm run qa:contracts` (**33 migrations**), `npm run typecheck` (zero errors), full offline suite (**240/240**, zero failures/skips), and production build with non-routable Supabase placeholders all passed. Build emitted three webpack cache big-string warnings but no errors. No authenticated DB, paid Gemini, production deployment, or migration operation was performed. The previously recorded 20-question lexical RAG diagnostic remains 16/20 recall@1 and 20/20 recall@3; live semantic evaluation is still blocked.

## Remaining risks and independent audit findings

- **P1:** Live isolated Supabase/RLS and Gemini RAG evaluation remain unverified; keep the mentor flag off in production until migration 0033, ingestion, two-user authorization and citation checks pass.
- **P1:** Existing dependency advisories remain (one moderate, two high); evaluate compatible fixes rather than forcing a major upgrade.
- **P1:** Legacy certification/occupation management and Orbit Lab preview routes remain as compatibility/demo debt. Further removal needs link, QA and shared-CSS migration review.
- **P2:** Production Railway settings and the currently deployed site were not changed or verified by this branch's offline build.
- **P2:** Sparks charging and referrals remain in storage and APIs for existing users; navigation is quieter, but charging-enabled environments still require an explicit low-balance support path.

Historical audits in this directory describe earlier phases and should not be read as proof that retired features remain active.
