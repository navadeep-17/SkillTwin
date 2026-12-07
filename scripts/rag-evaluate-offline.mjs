/** Transparent lexical diagnostic; this is NOT a semantic embedding benchmark. */
import { readFileSync } from "node:fs";
import { KNOWLEDGE_DOCUMENTS } from "../lib/domain/rag-knowledge.ts";
const questions=JSON.parse(readFileSync(new URL("../tests/fixtures/rag-evaluation.json",import.meta.url),"utf8"));
const terms=text=>new Set(text.toLowerCase().match(/[a-z]{3,}/g)??[]);
let top1=0,top3=0;
for(const entry of questions){
  const query=terms(entry.question);
  const ranking=KNOWLEDGE_DOCUMENTS.map(document=>({id:document.id,
    score:[...query].filter(word=>terms(document.title+" "+document.section+" "+document.content).has(word)).length
  })).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  if(ranking[0].id===entry.documentId)top1++;
  if(ranking.slice(0,3).some(item=>item.id===entry.documentId))top3++;
}
console.log(JSON.stringify({kind:"lexical-diagnostic-not-semantic-rag",questions:questions.length,
  recallAt1:top1,recallAt3:top3,denominator:questions.length}));
