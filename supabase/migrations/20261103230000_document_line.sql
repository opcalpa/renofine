-- "Fråga dina projektdokument": en rad som beskriver varje dokument (dag 4, mätt på Carls egna dokument).
--
-- MÄTT 2026-11-03, privat testset (64 riktiga PDF:er från Furusundsgatan 14 och Rindögatan 27):
-- recall@8 8/11. Missarna var dokument vars text inte säger vad de är: "Faktura3307.pdf" med
-- "Offertpris - I etap - 60%" kom 22:a på "vad fakturerade elektrikern för första etappen", en
-- markisfaktura utan ordet markis i texten hamnade utanför topp 30, och IKEA-kvittonas långa
-- listor tog platserna. Svarsmodellen tog då slutfakturan och kallade den första etappen.
--
-- Nu skriver index-document en rad per dokument (typ, avsändare, vad det gäller, vardagsord),
-- lägger den före varje bits embedding och sparar den här. Sökningen returnerar raden så att
-- svaret vet vilket slags dokument ett utdrag kommer ur.
--
-- REVERT:
--   DROP FUNCTION IF EXISTS public.search_document_chunks(uuid, text, extensions.vector, int);
--   kör om 20261103210000_search_document_chunks_lean.sql (från CREATE OR REPLACE FUNCTION)
--   ALTER TABLE public.indexed_documents DROP COLUMN IF EXISTS summary;

ALTER TABLE public.indexed_documents ADD COLUMN IF NOT EXISTS summary text;

-- The return type changes, so the function is dropped first.
DROP FUNCTION IF EXISTS public.search_document_chunks(uuid, text, extensions.vector, int);

CREATE OR REPLACE FUNCTION public.search_document_chunks(
  p_project_id uuid,
  p_query text,
  p_embedding extensions.vector(1536),
  p_limit int DEFAULT 8
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  file_path text,
  file_name text,
  document_line text,
  page int,
  content text,
  score double precision,
  vec_rank int,
  fts_rank int,
  lit_rank int
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, extensions
AS $$
WITH
  gate AS (
    SELECT 1 FROM my_project_ids() AS pid WHERE pid = p_project_id
  ),
  -- NOT MATERIALIZED: used by three arms; materialised it copied every piece with its
  -- 1536-float embedding (~30 MB at 5 000 pieces) before any arm ran.
  scoped AS NOT MATERIALIZED (
    SELECT c.id, c.embedding, c.tsv, c.lit FROM document_chunks c
    WHERE c.project_id = p_project_id AND EXISTS (SELECT 1 FROM gate)
  ),
  q AS (
    SELECT
      CASE WHEN plainto_tsquery('swedish', coalesce(p_query, ''))::text = '' THEN NULL
           ELSE to_tsquery('swedish', replace(plainto_tsquery('swedish', p_query)::text, ' & ', ' | '))
      END AS tsq,
      ARRAY(
        SELECT lower(replace(m[1], ' ', ''))
        FROM regexp_matches(coalesce(p_query, ''), '([A-Za-z0-9]*[0-9][A-Za-z0-9.,/-]*)', 'g') AS m
        WHERE length(m[1]) >= 3
      ) AS tokens
  ),
  vec AS (
    SELECT s.id, row_number() OVER (ORDER BY s.embedding <=> p_embedding)::int AS rn
    FROM scoped s
    WHERE p_embedding IS NOT NULL AND s.embedding IS NOT NULL
    ORDER BY s.embedding <=> p_embedding
    LIMIT 30
  ),
  fts AS (
    SELECT s.id, row_number() OVER (ORDER BY ts_rank_cd(s.tsv, q.tsq) DESC)::int AS rn
    FROM scoped s, q
    WHERE q.tsq IS NOT NULL AND s.tsv @@ q.tsq
    ORDER BY ts_rank_cd(s.tsv, q.tsq) DESC
    LIMIT 30
  ),
  lit AS (
    SELECT s.id, row_number() OVER (ORDER BY count(*) DESC)::int AS rn
    FROM scoped s, q, unnest(q.tokens) AS t
    WHERE s.lit LIKE '%' || t || '%'
    GROUP BY s.id
    ORDER BY count(*) DESC
    LIMIT 10
  ),
  fused AS (
    SELECT id,
           sum(1.0 / (60 + rn)) AS score,
           min(rn) FILTER (WHERE arm = 'vec') AS vec_rank,
           min(rn) FILTER (WHERE arm = 'fts') AS fts_rank,
           min(rn) FILTER (WHERE arm = 'lit') AS lit_rank
    FROM (
      SELECT id, rn, 'vec' AS arm FROM vec
      UNION ALL SELECT id, rn, 'fts' FROM fts
      UNION ALL SELECT id, rn, 'lit' FROM lit
    ) u
    GROUP BY id
  )
SELECT c.id, c.document_id, c.file_path, d.file_name, d.summary, c.page, c.content,
       f.score::double precision, f.vec_rank::int, f.fts_rank::int, f.lit_rank::int
FROM fused f
JOIN document_chunks c ON c.id = f.id
JOIN indexed_documents d ON d.id = c.document_id
ORDER BY f.score DESC, c.page
LIMIT greatest(1, least(coalesce(p_limit, 8), 30));
$$;

REVOKE ALL ON FUNCTION public.search_document_chunks(uuid, text, extensions.vector, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_document_chunks(uuid, text, extensions.vector, int) TO authenticated;
