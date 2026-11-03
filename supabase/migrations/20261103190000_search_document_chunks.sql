-- "Fråga dina projektdokument", dag 2: sökningen (docs/rag-projektdokument-2026-11.md § 4).
--
-- Tre listor slås ihop med Reciprocal Rank Fusion (k = 60), utan att blanda poäng
-- från olika mått:
--   vec  — cosinus mot frågans embedding: hittar "garanti" när frågan säger "reklamation".
--   fts  — svensk fulltext, ORD FÖR ORD MED ELLER: en fråga på vardagssvenska ("vad
--          gäller för garantin på köksfläkten") har ord som inte står i dokumentet, och
--          websearch_to_tsquery kräver alla. ts_rank_cd belönar bitar som har flera.
--   lit  — ord i frågan som bär en siffra ("30412", "S 0502-Y", "4711"), som
--          teckenföljd: det embeddings av korta koder är dåliga på. Siffergrupper med
--          mellanslag ("61 911") jämförs utan mellanslag.
--
-- SÄKERHET, samma två lager som global_search:
--   1. Grinden: projektet måste vara i my_project_ids() (äger, delad, via adress; utan
--      admin-bypass och utan public_demo). Anonym → tom → noll rader.
--   2. Bältet: SECURITY INVOKER, så RLS på document_chunks (user_can_view_project_files)
--      gäller ovanpå. En delad kund utan filrätt får noll bitar trots att grinden släpper.
--
-- Exakt sökning, inget HNSW (§ 2): ett projekts bitar är få, och recall i hämtningen
-- ska vara 100 % så att evalen mäter chunkningen och inte indexet.
--
-- REVERT:
--   DROP FUNCTION IF EXISTS public.search_document_chunks(uuid, text, extensions.vector, int);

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
  scoped AS (
    SELECT c.* FROM document_chunks c, gate WHERE c.project_id = p_project_id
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
    WHERE lower(regexp_replace(s.content, '([0-9]) (?=[0-9]{3})', '\1', 'g')) LIKE '%' || t || '%'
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
SELECT c.id, c.document_id, c.file_path, d.file_name, c.page, c.content,
       f.score::double precision, f.vec_rank::int, f.fts_rank::int, f.lit_rank::int
FROM fused f
JOIN document_chunks c ON c.id = f.id
JOIN indexed_documents d ON d.id = c.document_id
ORDER BY f.score DESC, c.page
LIMIT greatest(1, least(coalesce(p_limit, 8), 30));
$$;

REVOKE ALL ON FUNCTION public.search_document_chunks(uuid, text, extensions.vector, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_document_chunks(uuid, text, extensions.vector, int) TO authenticated;
