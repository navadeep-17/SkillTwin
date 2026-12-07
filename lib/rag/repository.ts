import "server-only";
import { getSql } from "@/lib/db/postgres";
import type { KnowledgeChunk, RetrievedChunk } from "@/lib/domain/rag-chunking";
import { EMBEDDING_DIMENSIONS, validateVector } from "@/lib/rag/embedding";

export type EmbeddedChunk = { chunk: KnowledgeChunk; vector: number[] };
export interface KnowledgeRepository {
  ingest(rows: readonly EmbeddedChunk[], model: string, version: string): Promise<number>;
  search(vector: number[], model: string, version: string, limit: number, skillSlug?: string): Promise<RetrievedChunk[]>;
}

export class PostgresKnowledgeRepository implements KnowledgeRepository {
  async ingest(rows: readonly EmbeddedChunk[], model: string, version: string): Promise<number> {
    if (!model || !version || rows.length > 16) throw new Error("INVALID_KNOWLEDGE_INGEST");
    for (const row of rows) validateVector(row.vector);
    const sql=getSql();
    return sql.begin(async tx => {
      let changed=0;
      for (const {chunk,vector} of rows) {
        await tx.unsafe(`insert into public.knowledge_documents
          (id,title,skill_slug,source_url,source_attribution,content_license,content_version,content_checksum)
          values ($1,$2,$3,$4,$5,$6,$7,$8)
          on conflict (id) do update set title=excluded.title,skill_slug=excluded.skill_slug,
          source_url=excluded.source_url,source_attribution=excluded.source_attribution,
          content_license=excluded.content_license,content_version=excluded.content_version,
          content_checksum=excluded.content_checksum,updated_at=now()
          where (knowledge_documents.title,knowledge_documents.skill_slug,knowledge_documents.source_url,
            knowledge_documents.source_attribution,knowledge_documents.content_license,
            knowledge_documents.content_version,knowledge_documents.content_checksum)
            is distinct from
            (excluded.title,excluded.skill_slug,excluded.source_url,excluded.source_attribution,
              excluded.content_license,excluded.content_version,excluded.content_checksum)`,
          [chunk.documentId,chunk.title,chunk.skillSlug,chunk.sourceUrl,chunk.sourceAttribution,
            chunk.contentLicense,chunk.version,chunk.documentChecksum]);
        const inserted=await tx.unsafe(`insert into public.knowledge_chunks
          (id,document_id,section,ordinal,content,checksum,document_checksum) values ($1,$2,$3,$4,$5,$6,$7)
          on conflict (id) do update set section=excluded.section,ordinal=excluded.ordinal,
          content=excluded.content,checksum=excluded.checksum,document_checksum=excluded.document_checksum
          where knowledge_chunks.checksum is distinct from excluded.checksum
            or knowledge_chunks.document_checksum is distinct from excluded.document_checksum returning id`,
          [chunk.id,chunk.documentId,chunk.section,chunk.ordinal,chunk.content,chunk.checksum,chunk.documentChecksum]);
        const embedded=await tx.unsafe(`insert into public.knowledge_embeddings
          (chunk_id,model,model_version,dimensions,embedding)
          values ($1,$2,$3,$4,$5::extensions.vector)
          on conflict (chunk_id,model,model_version) do update set embedding=excluded.embedding,
          dimensions=excluded.dimensions where knowledge_embeddings.embedding is distinct from excluded.embedding
          returning chunk_id`,[chunk.id,model,version,EMBEDDING_DIMENSIONS,JSON.stringify(vector)]);
        if (inserted.length || embedded.length) changed++;
      }
      return changed;
    });
  }

  async search(vector:number[],model:string,version:string,limit:number,skillSlug?:string):Promise<RetrievedChunk[]> {
    validateVector(vector);
    if (!model || !version || !Number.isInteger(limit) || limit<1 || limit>10) throw new Error("INVALID_KNOWLEDGE_SEARCH");
    const sql=getSql();
    const rows=await sql.unsafe(`select c.id,c.document_id,c.section,c.ordinal,c.content,c.checksum,
      d.skill_slug,d.title,d.source_url,d.source_attribution,d.content_license,d.content_version,d.content_checksum,
      1-(e.embedding <=> $1::extensions.vector) as similarity
      from public.knowledge_embeddings e
      join public.knowledge_chunks c on c.id=e.chunk_id
      join public.knowledge_documents d on d.id=c.document_id
      where e.model=$2 and e.model_version=$3 and e.dimensions=$4
        and ($5::text is null or d.skill_slug=$5)
        and d.content_checksum=c.document_checksum
      order by e.embedding <=> $1::extensions.vector,c.id limit $6`,
      [JSON.stringify(vector),model,version,EMBEDDING_DIMENSIONS,skillSlug??null,limit]);
    return rows.map(row=>({
      id:String(row.id),documentId:String(row.document_id),skillSlug:String(row.skill_slug),
      section:String(row.section),ordinal:Number(row.ordinal),content:String(row.content),
      checksum:String(row.checksum),documentChecksum:String(row.content_checksum),title:String(row.title),
      sourceUrl:String(row.source_url),sourceAttribution:String(row.source_attribution),
      contentLicense:String(row.content_license),version:String(row.content_version),
      similarity:Number(row.similarity)
    }));
  }
}
