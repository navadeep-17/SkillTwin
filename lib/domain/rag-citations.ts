import type { RetrievedChunk } from "./rag-chunking.js";

/** A citation ID is valid only when it came from this request's retrieval set. */
export function validateCitationIds(ids: readonly string[], chunks: readonly RetrievedChunk[]): string[] | null {
  if (!ids.length || ids.length > 5 || new Set(ids).size !== ids.length) return null;
  const allowed = new Set(chunks.map(chunk=>chunk.id));
  if (ids.some(id=>!allowed.has(id))) return null;
  return [...ids];
}

export type TrustedSource = { type:"knowledge_source"; id:string; label:string; url:string; chunkIds:string[] };
export function resolveTrustedSources(ids: readonly string[], chunks: readonly RetrievedChunk[]): TrustedSource[] {
  const valid=validateCitationIds(ids,chunks);
  if (!valid) throw new Error("INVALID_MENTOR_CITATIONS");
  const selected=valid.map(id=>chunks.find(chunk=>chunk.id===id)!);
  const grouped=new Map<string,TrustedSource>();
  for (const chunk of selected) {
    const existing=grouped.get(chunk.documentId);
    if (existing) existing.chunkIds.push(chunk.id);
    else grouped.set(chunk.documentId,{type:"knowledge_source",id:chunk.documentId,
      label:chunk.title,url:chunk.sourceUrl,chunkIds:[chunk.id]});
  }
  return [...grouped.values()];
}
