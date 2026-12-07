# SkillTwin Phase 4 evaluation

## Verification levels

| Area | Status | Evidence |
|---|---|---|
| Auth, onboarding, resume/manual entry, evidence, gap, roadmap, assessment/replan | Offline-tested | The 273-case offline suite exercises domain and API contracts; no authenticated end-to-end database run in this environment. |
| Gemini embedding transport | Mocked offline | Request task types, 768 dimensions, vector validation, local-only selection and error handling tested without API use. |
| RAG retrieval, citations, learner scoping | Mocked offline | Existing RAG unit tests; migration and real vector search not executed. |
| Production | Not tested | No deployment, production flag enablement, or production migration. |

The 20-question [frozen set](../../tests/fixtures/rag-evaluation.json) currently has only a **lexical diagnostic**: 16/20 recall@1 and 20/20 recall@3. Those values do not measure Gemini or pgvector retrieval. Semantic Hit Rate@K, Recall@K, MRR, out-of-scope rejection, retrieval latency, citation validity, and synthetic multi-capability mentor outputs are **unmeasured**, because neither an isolated pgvector database nor authorized API requests were available. No benchmark value is inferred from mocked tests.

Node.js 22 Phase 4 verification before simplification: `npm run typecheck:core`, `npm run test:core` (20/20), `npm run qa:contracts` (33 migrations), `npm run typecheck`, and `npm run build` passed. The complete suite was **273/273**. After removing feature-specific Arena, live-job and Ollama tests, the retained suite is **240/240** with three new cleanup regression cases. Build used non-routable Supabase placeholders; no database or paid Gemini request was made.

For the live evaluation, rank each question's retrieved document IDs against its labeled ID: Hit Rate@K is the fraction of questions with a relevant document in the first K; Recall@K is relevant retrieved divided by relevant labeled documents (one per current question); MRR averages reciprocal rank of the first relevant result. Add explicitly out-of-scope questions and count correct refusals separately. Time query embedding plus vector retrieval, then check every answer citation ID is in the returned retrieval set. Compare these results with the lexical diagnostic, labeling both methods clearly.

## Minimal remaining setup

Provide the URL, anon key, and database connection string of an **explicitly identified non-production Supabase development project** with migration permissions and pgvector availability. Provide a Gemini API key only when paid/API-request approval is granted. Do not paste credentials into chat or commit them; configure them in a local ignored environment file or development secret store. Until then, keep `SKILLTWIN_RAG_MENTOR_ENABLED=false` and do not claim live RAG or release readiness.
