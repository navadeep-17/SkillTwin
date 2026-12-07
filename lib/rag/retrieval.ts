import "server-only";
import type { EmbeddingProvider } from "@/lib/rag/embedding";
import type { KnowledgeRepository } from "@/lib/rag/repository";
import type { RetrievedChunk } from "@/lib/domain/rag-chunking";

export type RetrievalResult = { status:"FOUND"; chunks:RetrievedChunk[]; model:string; version:string }
  | { status:"INSUFFICIENT"; chunks:[]; reason:"NO_RELEVANT_CONTENT" | "EMPTY_QUERY" };

export function normalizeLearningQuery(raw:string):string {
  return raw.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,2000);
}

export class RetrievalService {
  constructor(private readonly embeddings:EmbeddingProvider,private readonly repository:KnowledgeRepository) {}

  async retrieve(question:string,options:{skillSlug?:string;topK?:number;minSimilarity?:number}={}):Promise<RetrievalResult> {
    const query=normalizeLearningQuery(question);
    if (!query) return {status:"INSUFFICIENT",chunks:[],reason:"EMPTY_QUERY"};
    const topK=Math.min(5,Math.max(1,Math.floor(options.topK??5)));
    const minimum=options.minSimilarity??0.55;
    if (!Number.isFinite(minimum)||minimum<0||minimum>1) throw new Error("INVALID_RELEVANCE_THRESHOLD");
    const embedded=await this.embeddings.embed([query],"rag_query_embedding");
    const rows=await this.repository.search(embedded.vectors[0],embedded.model,embedded.version,
      Math.min(10,topK*2),options.skillSlug);
    const seen=new Set<string>();
    let contextChars=0;
    const selected=rows.filter(row=>{
      if (!Number.isFinite(row.similarity)||row.similarity<minimum||seen.has(row.id))return false;
      if (contextChars+row.content.length>3200)return false;
      seen.add(row.id);contextChars+=row.content.length;return true;
    }).slice(0,topK);
    return selected.length?{status:"FOUND",chunks:selected,model:embedded.model,version:embedded.version}
      :{status:"INSUFFICIENT",chunks:[],reason:"NO_RELEVANT_CONTENT"};
  }
}
