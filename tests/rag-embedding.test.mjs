import test from "node:test";
import assert from "node:assert/strict";
import { OllamaEmbeddingProvider } from "../lib/rag/embedding.ts";

test("embedding fails closed on non-loopback endpoints", async () => {
  const provider=new OllamaEmbeddingProvider("local-embed","https://example.invalid",1000);
  await assert.rejects(provider.embed(["private learner text"],"rag_query_embedding"),/AI_INVALID_CONFIG/);
});

test("embedding request remains local and rejects redirects", async () => {
  const original=globalThis.fetch;
  let request;
  globalThis.fetch=async (url,options)=>{
    request={url,options};
    return {ok:true,json:async()=>({embeddings:[Array(768).fill(0.01)]})};
  };
  try {
    const result=await new OllamaEmbeddingProvider("local-embed","http://127.0.0.1:11434",1000)
      .embed(["test sentence"],"rag_query_embedding");
    assert.equal(result.dimensions,768);
    assert.equal(request.url,"http://127.0.0.1:11434/api/embed");
    assert.equal(request.options.redirect,"error");
    assert.equal(JSON.parse(request.options.body).input[0],"test sentence");
  } finally { globalThis.fetch=original; }
});

test("embedding dimensions are validated before persistence", async () => {
  const original=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,json:async()=>({embeddings:[[0.1,0.2]]})});
  try {
    await assert.rejects(new OllamaEmbeddingProvider("local-embed").embed(["text"],"rag_query_embedding"),
      /AI_INVALID_STRUCTURED_OUTPUT/);
  } finally { globalThis.fetch=original; }
});
