-- "Fråga dina projektdokument", dag 1: indexet (fraga-projektdokumenten-rag-2026-10-30).
-- Arkitektur: docs/rag-projektdokument-2026-11.md § 2.
--
-- Projektfiler bor i storage utan metadatatabell. indexed_documents är indexerarens
-- bokföring: vilken fil som är läst, mot vilken version (storage-etag) och med vilket
-- utfall. document_chunks är bitarna som sökningen läser, en sida per bit.
--
-- SKRIVS BARA AV index-document (service role). Ingen INSERT/UPDATE/DELETE-policy:
-- en användare kan inte plantera bitar i ett projekt, bara be servern läsa en fil
-- hen har rätt till.
--
-- LÄSRÄTT PER BIT, samma predikat som storage (user_can_view_project_files): en bit
-- syns exakt när filen syns, för ägare och för delade med files_access view/edit.
-- Kund utan filrätt ser inga bitar. Rättigheten sitter i databasen, inte i svaret.
--
-- Inget HNSW-index ännu (§ 2): exakt cosinus över ett projekts några tusen bitar är
-- millisekunder och ger recall 100 % i hämtningen, så evalen mäter chunkningen.
--
-- REVERT:
--   DROP TABLE IF EXISTS public.document_chunks;
--   DROP TABLE IF EXISTS public.indexed_documents;
--   (extensionen vector lämnas kvar; den kostar inget oanvänd)

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.indexed_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  etag text NOT NULL,
  mime_type text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'indexed', 'failed', 'unsupported')),
  reason text,
  pages int,
  chars int,
  chunk_count int,
  error text,
  indexed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.indexed_documents.reason IS
  'Varför en fil inte går att fråga, som nyckel: scanned_pdf, too_large, type_not_supported, no_text. Översätts vid visning.';

CREATE INDEX IF NOT EXISTS indexed_documents_project_idx ON public.indexed_documents (project_id);

CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.indexed_documents(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  page int NOT NULL,
  chunk_index int NOT NULL,
  content text NOT NULL,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('swedish', content)) STORED,
  embedding extensions.vector(1536),
  embedding_model text NOT NULL DEFAULT 'text-embedding-3-small',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, page, chunk_index)
);

CREATE INDEX IF NOT EXISTS document_chunks_project_idx ON public.document_chunks (project_id);
CREATE INDEX IF NOT EXISTS document_chunks_tsv_idx ON public.document_chunks USING gin (tsv);

ALTER TABLE public.indexed_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read index rows of files you can view" ON public.indexed_documents;
CREATE POLICY "Read index rows of files you can view" ON public.indexed_documents
  FOR SELECT TO authenticated
  USING (public.user_can_view_project_files(file_path));

DROP POLICY IF EXISTS "Read chunks of files you can view" ON public.document_chunks;
CREATE POLICY "Read chunks of files you can view" ON public.document_chunks
  FOR SELECT TO authenticated
  USING (public.user_can_view_project_files(file_path));
