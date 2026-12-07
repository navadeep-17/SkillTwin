import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { z } from "zod";
import { AiGateway } from "../lib/ai/gateway.ts";

const originalFetch=globalThis.fetch;
const keys=["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","AI_PROVIDER","GEMINI_API_KEY"];
const original=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
afterEach(()=>{globalThis.fetch=originalFetch;for(const key of keys){
  if(original[key]===undefined)delete process.env[key];else process.env[key]=original[key];
}});
function configured(provider="gemini"){
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY="offline-placeholder";
  process.env.AI_PROVIDER=provider;
  process.env.GEMINI_API_KEY="offline-test-key";
}
const input={purpose:"synthetic_test",systemInstruction:"return JSON",prompt:"private synthetic marker",
  jsonSchema:{type:"object",properties:{answer:{type:"string"}},required:["answer"],additionalProperties:false},
  validator:z.object({answer:z.string()}).strict()};
const response=value=>Response.json({status:"completed",steps:[{type:"model_output",content:[{type:"text",text:value}]}]});

test("Gemini validates structured output and records metadata-only telemetry",async()=>{
  configured();const events=[];let request;
  globalThis.fetch=async(url,init)=>{request={url,body:JSON.parse(init.body)};return response('{"answer":"ok"}');};
  assert.deepEqual(await new AiGateway(event=>events.push(event)).generateJson(input),{answer:"ok"});
  assert.match(request.url,/\/v1beta\/interactions$/);
  assert.equal(request.body.store,false);
  assert.equal(events[0].provider,"gemini");
  assert.ok(!JSON.stringify(events).includes(input.prompt));
  assert.ok(!JSON.stringify(events).includes(process.env.GEMINI_API_KEY));
});
test("Gemini repairs invalid JSON once",async()=>{
  configured();let calls=0;
  globalThis.fetch=async()=>response(++calls===1?"not JSON":'{"answer":"fixed"}');
  assert.deepEqual(await new AiGateway().generateJson(input),{answer:"fixed"});
  assert.equal(calls,2);
});
test("Gemini timeout and HTTP errors are sanitized",async()=>{
  configured();globalThis.fetch=async(_url,init)=>new Promise((_resolve,reject)=>{
    init.signal.addEventListener("abort",()=>reject(init.signal.reason),{once:true});
  });
  const timer=setTimeout(()=>{},200);
  try{await assert.rejects(new AiGateway().generateJson({...input,timeoutMs:100}),/AI_TIMEOUT/);}
  finally{clearTimeout(timer);}
  globalThis.fetch=async()=>new Response("private resume",{status:429});
  await assert.rejects(new AiGateway().generateJson(input),error=>{
    assert.match(error.message,/GEMINI_INTERACTION_FAILED:429:rate_limited/);
    assert.ok(!error.message.includes("private resume"));return true;
  });
});
test("missing key is unconfigured; old local-only selection never calls Gemini",async()=>{
  configured();delete process.env.GEMINI_API_KEY;
  assert.equal(await new AiGateway().generateJson(input),null);
  configured("ollama");globalThis.fetch=()=>{throw Error("must not call Gemini");};
  await assert.rejects(new AiGateway().generateJson(input),/AI_PROVIDER_UNSUPPORTED/);
});
