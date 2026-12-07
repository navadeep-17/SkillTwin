import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { z } from "zod";
import { AiGateway } from "../lib/ai/gateway.ts";
import { getGeminiStructuredClient } from "../lib/ai/gemini-interactions.ts";
import { ollamaEndpoint } from "../lib/ai/providers/ollama.ts";

const originalFetch = globalThis.fetch;
const keys = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "AI_PROVIDER",
  "AI_TIMEOUT_MS", "GEMINI_API_KEY", "OLLAMA_MODEL", "OLLAMA_BASE_URL"];
const originals = Object.fromEntries(keys.map(key => [key, process.env[key]]));

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of keys) {
    if (originals[key] === undefined) delete process.env[key];
    else process.env[key] = originals[key];
  }
});

function configured(provider = "gemini") {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "offline-placeholder";
  process.env.AI_PROVIDER = provider;
  process.env.GEMINI_API_KEY = "test-key-never-sent-to-real-provider";
  process.env.OLLAMA_MODEL = "synthetic-test-model";
  delete process.env.OLLAMA_BASE_URL;
}

const schema = z.object({ answer: z.string() }).strict();
const input = {
  purpose: "synthetic_test",
  systemInstruction: "return JSON",
  prompt: "private synthetic marker",
  jsonSchema: { type: "object", properties: { answer: { type: "string" } },
    required: ["answer"], additionalProperties: false },
  validator: schema
};
const geminiResponse = value => Response.json({
  status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: value }] }]
});

test("default Gemini route validates structured output and records safe telemetry", async () => {
  configured();
  delete process.env.AI_PROVIDER;
  const calls = [], events = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return geminiResponse('{"answer":"ok"}');
  };
  assert.deepEqual(await new AiGateway(event => events.push(event)).generateJson(input), { answer: "ok" });
  assert.match(calls[0].url, /\/v1beta\/interactions$/);
  assert.equal(calls[0].body.store, false);
  assert.equal(events[0].provider, "gemini");
  assert.equal(events[0].outcome, "success");
  assert.equal(events[0].repairCount, 0);
  assert.ok(!JSON.stringify(events).includes("private synthetic marker"));
  assert.ok(!JSON.stringify(events).includes(process.env.GEMINI_API_KEY));
});

test("explicit Ollama route uses loopback structured non-streaming generation and provider token counts", async () => {
  configured("ollama");
  const events = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "http://127.0.0.1:11434/api/generate");
    assert.equal(init.redirect, "error", "local inference must not follow redirects");
    const body = JSON.parse(init.body);
    assert.equal(body.stream, false);
    assert.deepEqual(body.format, input.jsonSchema);
    assert.equal(body.model, "synthetic-test-model");
    return Response.json({ response: '{"answer":"local"}', prompt_eval_count: 12, eval_count: 4 });
  };
  assert.deepEqual(await new AiGateway(event => events.push(event)).generateJson(input), { answer: "local" });
  assert.equal(events[0].provider, "ollama");
  assert.equal(events[0].inputTokens, 12);
  assert.equal(events[0].outputTokens, 4);
});

test("Gemini invalid JSON or schema has one bounded repair attempt", async () => {
  configured();
  let calls = 0;
  const events = [];
  globalThis.fetch = async () => geminiResponse(++calls === 1 ? "not JSON" : '{"answer":"repaired"}');
  assert.deepEqual(await new AiGateway(event => events.push(event)).generateJson(input), { answer: "repaired" });
  assert.equal(calls, 2);
  assert.equal(events[0].repairCount, 1);
  calls = 0;
  globalThis.fetch = async () => geminiResponse(++calls === 1 ? '{"answer":4}' : "still invalid");
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /GEMINI_INVALID_STRUCTURED_OUTPUT:invalid_json/);
  assert.equal(calls, 2);
});

test("Gemini timeouts and HTTP failures expose only safe classifications", async () => {
  configured();
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
  });
  const keepAlive = setTimeout(() => {}, 200);
  try {
    await assert.rejects(new AiGateway(() => {}).generateJson({ ...input, timeoutMs: 100 }), /AI_TIMEOUT/);
  } finally {
    clearTimeout(keepAlive);
  }
  globalThis.fetch = async () => new Response("private resume and secret key", { status: 429 });
  await assert.rejects(new AiGateway(() => {}).generateJson(input), error => {
    assert.match(error.message, /GEMINI_INTERACTION_FAILED:429:rate_limited/);
    assert.ok(!error.message.includes("private resume"));
    return true;
  });
});

test("missing Gemini key returns null; missing Ollama model fails closed", async () => {
  configured();
  delete process.env.GEMINI_API_KEY;
  const events = [];
  assert.equal(await new AiGateway(event => events.push(event)).generateJson(input), null);
  assert.equal(events[0].outcome, "unconfigured");
  configured("ollama");
  delete process.env.OLLAMA_MODEL;
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_INVALID_CONFIG/);
});

test("Ollama rejects cloud, LAN and credential-bearing endpoints before fetch", async () => {
  configured("ollama");
  for (const raw of ["https://example.com", "http://192.168.1.5:11434", "http://user:pass@127.0.0.1:11434"]) {
    assert.throws(() => ollamaEndpoint(raw), /AI_INVALID_CONFIG/);
  }
  process.env.OLLAMA_BASE_URL = "https://example.com";
  globalThis.fetch = () => { throw Error("must not fetch"); };
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_INVALID_CONFIG/);
});

test("Ollama redirect failure never retries against a cloud endpoint", async () => {
  configured("ollama");
  let calls = 0;
  globalThis.fetch = async (_url, init) => {
    calls += 1;
    assert.equal(init.redirect, "error");
    throw new TypeError("redirect blocked");
  };
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_NETWORK_FAILURE/);
  assert.equal(calls, 1);
});

test("Ollama unavailable, invalid JSON and schema failures are sanitized", async () => {
  configured("ollama");
  globalThis.fetch = async () => { throw Error("private prompt and URL"); };
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_NETWORK_FAILURE/);
  globalThis.fetch = async () => Response.json({ response: "not JSON" });
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_INVALID_STRUCTURED_OUTPUT/);
  globalThis.fetch = async () => Response.json({ response: '{"answer":9}' });
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_INVALID_STRUCTURED_OUTPUT/);
  globalThis.fetch = async () => new Response("private prompt", { status: 404 });
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_INVALID_CONFIG/);
});

test("Ollama timeout and unsupported legacy provider fail without cloud fallback", async () => {
  configured("ollama");
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
  });
  const keepAlive = setTimeout(() => {}, 200);
  try {
    await assert.rejects(new AiGateway(() => {}).generateJson({ ...input, timeoutMs: 100 }), /AI_TIMEOUT/);
  } finally { clearTimeout(keepAlive); }
  process.env.AI_PROVIDER = "openai";
  globalThis.fetch = () => { throw Error("must not contact any provider"); };
  await assert.rejects(new AiGateway(() => {}).generateJson(input), /AI_PROVIDER_UNSUPPORTED/);
});

test("Gemini read-tool selector retains dedicated GenerateContent endpoint and local-only guard", async () => {
  configured();
  globalThis.fetch = async (url, init) => {
    assert.match(url, /:generateContent$/);
    assert.ok(!url.includes("/interactions"));
    assert.equal(JSON.parse(init.body).generationConfig.responseMimeType, "application/json");
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"read"}' }] } }] });
  };
  assert.deepEqual(await getGeminiStructuredClient().generateLowLatencyJson(input), { answer: "read" });
  const source = readFileSync(new URL("../lib/services/chat/agent-read-orchestrator.ts", import.meta.url), "utf8");
  assert.match(source, /AI_PROVIDER.*gemini.*return fallback\(\)/);
});
