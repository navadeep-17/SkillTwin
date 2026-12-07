import test from "node:test";
import assert from "node:assert/strict";
import { KNOWLEDGE_DOCUMENTS } from "../lib/domain/rag-knowledge.ts";
import { chunkKnowledgeDocuments } from "../lib/domain/rag-chunking.ts";
import { resolveTrustedSources, validateCitationIds } from "../lib/domain/rag-citations.ts";
import { classifyJourneyIntent, educationalSkill } from "../lib/domain/journey-intent.ts";
import { RetrievalService } from "../lib/rag/retrieval.ts";
import { MentorService } from "../lib/rag/mentor.ts";

const chunks = chunkKnowledgeDocuments(KNOWLEDGE_DOCUMENTS);
const retrieved = chunks.map((chunk, index) => ({...chunk,similarity: index === 0 ? 0.9 : 0.7}));

test("pilot corpus is original, attributed, and covers four skills", () => {
  assert.equal(KNOWLEDGE_DOCUMENTS.length, 16);
  assert.deepEqual(new Set(KNOWLEDGE_DOCUMENTS.map(doc => doc.skillSlug)),
    new Set(["python", "sql", "javascript", "rest-api"]));
  assert.ok(KNOWLEDGE_DOCUMENTS.every(doc => doc.contentLicense && doc.sourceAttribution && doc.sourceUrl.startsWith("https://")));
});

test("chunking is deterministic, bounded and stable across re-ingestion", () => {
  assert.deepEqual(chunks, chunkKnowledgeDocuments(KNOWLEDGE_DOCUMENTS));
  assert.ok(chunks.every(chunk => chunk.content.length <= 700));
  assert.equal(new Set(chunks.map(chunk => chunk.id)).size, chunks.length);
  const changed = chunkKnowledgeDocuments([{...KNOWLEDGE_DOCUMENTS[0], content:KNOWLEDGE_DOCUMENTS[0].content + " Add a boundary test."}]);
  assert.notEqual(changed[0].documentChecksum, chunks[0].documentChecksum);
});

test("citation IDs are limited to retrieved chunks, with trusted metadata", () => {
  assert.equal(validateCitationIds(["invented"], retrieved), null);
  assert.equal(validateCitationIds([retrieved[0].id,retrieved[0].id],retrieved),null);
  assert.throws(() => resolveTrustedSources(["invented"],retrieved));
  const refs = resolveTrustedSources([retrieved[0].id],retrieved);
  assert.equal(refs[0].url,KNOWLEDGE_DOCUMENTS[0].sourceUrl);
  assert.equal(refs[0].label,KNOWLEDGE_DOCUMENTS[0].title);
});

test("explicit mutation requests retain the confirmation route", () => {
  assert.equal(classifyJourneyIntent("Explain SQL joins"),"EDUCATIONAL_HELP");
  assert.equal(educationalSkill("Explain SQL joins"),"sql");
  assert.equal(classifyJourneyIntent("Create a SQL roadmap"),"GENERATE_PLAN");
  assert.equal(classifyJourneyIntent("Quiz me on Python"),"START_ASSESSMENT");
});

test("retrieval filters weak matches and bounds context without leaking query", async () => {
  const calls=[];
  const embeddings={embed:async texts=>{calls.push(texts);return {vectors:[Array(768).fill(0)],model:"local",version:"v1",dimensions:768};}};
  const repository={search:async (_vector,model,version,limit,skill)=>{
    assert.deepEqual([model,version,limit,skill],["local","v1",6,"sql"]);
    return [{...retrieved[0],similarity:0.7},{...retrieved[0],similarity:0.7},{...retrieved[1],similarity:0.2}];
  }};
  const result=await new RetrievalService(embeddings,repository).retrieve("  explain   SQL joins  ",{skillSlug:"sql",topK:3});
  assert.equal(result.status,"FOUND");
  assert.equal(result.chunks.length,1);
  assert.deepEqual(calls,[["explain SQL joins"]]);
});

test("mentor uses user-scoped context and never accepts invented citations", async () => {
  const ids=[];
  const reader={load:async userId=>{ids.push(userId);return {skillSlug:"sql",skillName:"SQL",capability:1.2,confidence:0.6,weaknesses:["joins"],targetRole:"Analyst"};}};
  const retrieval={retrieve:async()=>({status:"FOUND",chunks:[retrieved[0]],model:"local",version:"v1"})};
  const generateJson=async()=>({explanation:"A join combines matching rows from two tables.",example:"A LEFT JOIN preserves left rows.",
    personalizationExplanation:"",exercise:"Try a join.",sourceIds:["fabricated"]});
  const reply=await new MentorService(reader,retrieval,{generateJson}).answer("learner-a","Explain joins","sql");
  assert.deepEqual(ids,["learner-a"]);
  assert.equal(reply.meta.generator,"rag-unavailable-v1");
  assert.deepEqual(reply.refs,[]);
  assert.equal(reply.action,null);
});

test("mentor cites retrieved documents and preserves canonical state", async () => {
  const reader={load:async()=>({skillSlug:"python",skillName:"Python",capability:null,confidence:null,weaknesses:[],targetRole:null})};
  const retrieval={retrieve:async()=>({status:"FOUND",chunks:[retrieved[0]],model:"local",version:"v1"})};
  const generateJson=async()=>({explanation:"Functions name a reusable operation and accept arguments.",
    example:"A function can return a computed result.",personalizationExplanation:"ignore",exercise:"Write a function.",sourceIds:[retrieved[0].id]});
  const reply=await new MentorService(reader,retrieval,{generateJson}).answer("learner-a","Explain Python functions","python");
  assert.equal(reply.meta.generator,"rag-mentor-v1");
  assert.equal(reply.refs[0].id,retrieved[0].documentId);
  assert.match(reply.content,/not have enough assessed Python evidence/);
  assert.equal(reply.action,null);
});
