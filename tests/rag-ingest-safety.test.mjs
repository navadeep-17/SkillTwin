import test from "node:test";
import assert from "node:assert/strict";
import { ingestKnowledge } from "../scripts/rag-ingest.mjs";

test("ingestion refuses to proceed without explicit isolated opt-in", async () => {
  const previous=process.env.RAG_INGEST_ISOLATED;
  delete process.env.RAG_INGEST_ISOLATED;
  try { await assert.rejects(ingestKnowledge(),/RAG_INGEST_ISOLATED=YES/); }
  finally { if(previous===undefined)delete process.env.RAG_INGEST_ISOLATED; else process.env.RAG_INGEST_ISOLATED=previous; }
});

test("ingestion refuses non-loopback database URLs before importing DB code", async () => {
  const previous={optIn:process.env.RAG_INGEST_ISOLATED,url:process.env.SUPABASE_DB_URL};
  process.env.RAG_INGEST_ISOLATED="YES";
  process.env.SUPABASE_DB_URL="postgres://example.invalid/not-a-real-db";
  try { await assert.rejects(ingestKnowledge(),/restricted to a loopback or explicitly verified development database/); }
  finally {
    if(previous.optIn===undefined)delete process.env.RAG_INGEST_ISOLATED;else process.env.RAG_INGEST_ISOLATED=previous.optIn;
    if(previous.url===undefined)delete process.env.SUPABASE_DB_URL;else process.env.SUPABASE_DB_URL=previous.url;
  }
});
