import test from "node:test";
import assert from "node:assert/strict";
import { GeminiEmbeddingProvider } from "../lib/rag/gemini-embedding.ts";
import { getEmbeddingProvider } from "../lib/rag/provider.ts";

test("Gemini retrieval uses documented task types, 768 dimensions, and normalized vectors", async () => {
  const previous=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async (url,options)=>{
    calls.push({url,options});
    return {ok:true,json:async()=>({embedding:{values:[3,4,...Array(766).fill(0)]}})};
  };
  try {
    const provider=new GeminiEmbeddingProvider("gemini-embedding-001","offline-test-key",1000);
    const query=await provider.embed(["SQL joins"],"rag_query_embedding");
    const document=await provider.embed(["An INNER JOIN matches rows."],"rag_document_embedding");
    assert.equal(query.vectors[0].length,768);
    assert.equal(query.vectors[0][0],0.6);
    assert.equal(document.version,query.version);
    assert.deepEqual(calls.map(call=>JSON.parse(call.options.body).taskType),["RETRIEVAL_QUERY","RETRIEVAL_DOCUMENT"]);
    assert.ok(calls.every(call=>JSON.parse(call.options.body).outputDimensionality===768 && call.options.redirect==="error"));
    assert.ok(calls.every(call=>!call.options.body.includes("resume")));
  } finally { globalThis.fetch=previous; }
});

test("Gemini embeddings reject incompatible models and invalid dimensions", async () => {
  await assert.rejects(new GeminiEmbeddingProvider("gemini-embedding-2","test-key").embed(["query"],"rag_query_embedding"),/AI_INVALID_CONFIG/);
  const previous=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,json:async()=>({embedding:{values:[1,2]}})});
  try { await assert.rejects(new GeminiEmbeddingProvider("gemini-embedding-001","test-key").embed(["query"],"rag_query_embedding"),/AI_INVALID_STRUCTURED_OUTPUT/); }
  finally { globalThis.fetch=previous; }
});

test("local-only selection never constructs the Gemini embedding provider", () => {
  const previous=process.env.AI_PROVIDER;
  process.env.AI_PROVIDER="ollama";
  try { assert.equal(getEmbeddingProvider().constructor.name,"OllamaEmbeddingProvider"); }
  finally { if(previous===undefined)delete process.env.AI_PROVIDER;else process.env.AI_PROVIDER=previous; }
});
