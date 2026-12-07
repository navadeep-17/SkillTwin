import { createHash } from "node:crypto";
import type { KnowledgeDocument } from "./rag-knowledge.js";

export type KnowledgeChunk = {
  id: string; documentId: string; skillSlug: string; section: string;
  ordinal: number; content: string; checksum: string; documentChecksum: string;
  title: string; sourceUrl: string; sourceAttribution: string; contentLicense: string; version: string;
};
export type RetrievedChunk = KnowledgeChunk & { similarity: number };

export const checksum = (text: string) => createHash("sha256").update(text).digest("hex");

/** Paragraph-first, bounded deterministic chunks with one short sentence overlap. */
export function chunkKnowledgeDocuments(documents: readonly KnowledgeDocument[], maxChars = 700): KnowledgeChunk[] {
  if (!Number.isInteger(maxChars) || maxChars < 250 || maxChars > 2000) throw new Error("INVALID_CHUNK_SIZE");
  const result: KnowledgeChunk[] = [];
  const seen = new Set<string>();
  for (const document of documents) {
    const normalized = document.content.replace(/\s+/g," ").trim();
    if (!normalized) continue;
    const documentChecksum = checksum(normalized);
    const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(s=>s.trim()).filter(Boolean) ?? [];
    let parts: string[] = [];
    const flush = () => {
      const content = parts.join(" ").trim();
      parts = [];
      if (!content) return;
      const digest = checksum(content);
      if (seen.has(digest)) return;
      seen.add(digest);
      const ordinal = result.filter(chunk=>chunk.documentId===document.id).length;
      result.push({
        id:`${document.id}-${digest.slice(0,12)}`,documentId:document.id,skillSlug:document.skillSlug,
        section:document.section,ordinal,content,checksum:digest,documentChecksum,
        title:document.title,sourceUrl:document.sourceUrl,sourceAttribution:document.sourceAttribution,
        contentLicense:document.contentLicense,version:document.version
      });
    };
    for (const sentence of sentences) {
      if (parts.length && (parts.join(" ").length + sentence.length + 1 > maxChars)) {
        const overlap = parts.at(-1) ?? "";
        flush();
        if (overlap.length <= 110 && overlap.length + sentence.length + 1 <= maxChars) parts.push(overlap);
      }
      if (sentence.length > maxChars) {
        // Source content is editor-curated; reject rather than splitting an
        // important sentence at an arbitrary character boundary.
        throw new Error("KNOWLEDGE_SENTENCE_TOO_LONG");
      }
      parts.push(sentence);
    }
    flush();
  }
  return result;
}
