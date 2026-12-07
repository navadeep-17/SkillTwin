-- Server-owned, public educational content only. No learner documents or PII.
-- Apply only to a verified isolated Supabase database during this phase.
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table if not exists public.knowledge_documents (
  id text primary key check (id ~ '^rag-[a-z0-9-]+-v[0-9]+$'),
  title text not null check (length(title) between 3 and 180),
  skill_slug text not null check (skill_slug in ('python','sql','javascript','rest-api')),
  source_url text not null check (source_url ~ '^https://'),
  source_attribution text not null,
  content_license text not null,
  content_version text not null,
  content_checksum text not null check (content_checksum ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id text primary key,
  document_id text not null references public.knowledge_documents(id) on delete cascade,
  section text not null,
  ordinal integer not null check (ordinal >= 0),
  content text not null check (length(content) between 1 and 2000),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  document_checksum text not null check (document_checksum ~ '^[0-9a-f]{64}$')
);

create table if not exists public.knowledge_embeddings (
  chunk_id text not null references public.knowledge_chunks(id) on delete cascade,
  model text not null,
  model_version text not null,
  dimensions integer not null check (dimensions = 768),
  embedding extensions.vector(768) not null,
  created_at timestamptz not null default now(),
  primary key (chunk_id, model, model_version)
);

create index if not exists ix_knowledge_documents_skill on public.knowledge_documents(skill_slug);
create index if not exists ix_knowledge_chunks_document on public.knowledge_chunks(document_id);
create index if not exists ix_knowledge_embeddings_model on public.knowledge_embeddings(model,model_version);

alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.knowledge_embeddings enable row level security;
revoke all on public.knowledge_documents,public.knowledge_chunks,public.knowledge_embeddings from anon,authenticated;
-- No authenticated/anon policies. Server Postgres role performs ingestion and retrieval.
