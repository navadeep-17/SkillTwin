/** Deliberately refuses remote databases, even when a valid URL is supplied. */
import { KNOWLEDGE_DOCUMENTS } from "../lib/domain/rag-knowledge.ts";
import { chunkKnowledgeDocuments } from "../lib/domain/rag-chunking.ts";

function verifyIsolatedDatabase() {
  if (process.env.RAG_INGEST_ISOLATED !== "YES") throw new Error("RAG_INGEST_ISOLATED=YES is required");
  const raw = process.env.SUPABASE_DB_URL;
  if (!raw) throw new Error("An explicit local SUPABASE_DB_URL is required");
  let url;
  try { url = new URL(raw); } catch { throw new Error("Invalid database URL"); }
  if (!["postgres:", "postgresql:"].includes(url.protocol)
    || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("RAG ingestion is restricted to a loopback database");
  }
  if (!process.env.RAG_EMBED_MODEL?.trim()) throw new Error("RAG_EMBED_MODEL is required");
}

export async function ingestKnowledge() {
  verifyIsolatedDatabase();
  const [{ OllamaEmbeddingProvider }, { PostgresKnowledgeRepository }] = await Promise.all([
    import("../lib/rag/embedding.ts"), import("../lib/rag/repository.ts")
  ]);
  const chunks = chunkKnowledgeDocuments(KNOWLEDGE_DOCUMENTS);
  const provider = new OllamaEmbeddingProvider();
  const repository = new PostgresKnowledgeRepository();
  let changed = 0;
  for (let index = 0; index < chunks.length; index += 16) {
    const batch = chunks.slice(index, index + 16);
    const embedded = await provider.embed(batch.map(chunk => chunk.content), "rag_document_embedding");
    changed += await repository.ingest(batch.map((chunk, offset) => ({chunk, vector: embedded.vectors[offset]})),
      embedded.model, embedded.version);
  }
  return changed;
}

if (process.argv[1]?.endsWith("rag-ingest.mjs")) {
  ingestKnowledge().then(count => console.log(`RAG ingestion completed; ${count} chunks changed.`))
    .catch(error => { console.error(error instanceof Error ? error.message : "RAG ingestion failed"); process.exitCode = 1; });
}
