import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
const path=name=>new URL("../"+name,import.meta.url);
const read=name=>readFileSync(path(name),"utf8");

test("Orbit keeps five primary areas and global Ask SkillTwin without retired promotions",()=>{
  const nav=read("components/orbit/orbit-preview-nav.tsx");
  for(const name of ["Today","My Twin","Journey","Prove","Explore"])assert.match(nav,new RegExp(`label: "${name}"`));
  assert.match(nav,/href="\/journey"/);
  for(const retired of ["/arena","/sparks","/certifications","/occupations","/overview?classic=1"])
    assert.ok(!nav.includes(`href="${retired}"`),retired);
});
test("Arena, standalone Focus and live-job network entry points are retired, historical migrations remain",()=>{
  for(const file of ["app/arena/page.tsx","app/api/arena/state/route.ts","extensions/chrome-focus-demo/manifest.json",
    "app/api/jobs/recommendations/route.ts","app/api/internal/jobs/collect/route.ts",
    ".github/workflows/collect-company-jobs.yml"])assert.equal(existsSync(path(file)),false,file);
  assert.ok(existsSync(path("supabase/migrations/0028_arena_ai_fallback.sql")));
});
test("old local-only provider setting cannot silently send data to Gemini",()=>{
  const gateway=read("lib/ai/gateway.ts"),provider=read("lib/rag/provider.ts");
  assert.match(gateway,/env\.AI_PROVIDER !== "gemini"/);
  assert.match(provider,/process\.env\.AI_PROVIDER === "ollama"\) throw/);
  assert.equal(existsSync(path("lib/ai/providers/ollama.ts")),false);
});
