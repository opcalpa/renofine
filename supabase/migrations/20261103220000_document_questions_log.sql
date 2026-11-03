-- "Fråga dina projektdokument", dag 3: loggen över frågor (docs/rag-projektdokument-2026-11.md § 5).
--
-- VARFÖR: materialet för "fem fall ur verkliga frågor per månad" in i facit, och för att
-- se när svaret var "saknas" fast dokumentet fanns. Skrivs bara av ask-documents
-- (service role). Läses bara av projektets ägare: en delad kunds frågor är hennes, men
-- ägaren är den som ansvarar för projektets dokument och för att rätta indexet.
--
-- DATA: frågetexten med personnummer maskade före lagring (i funktionen), vilka bitar som
-- hämtades, om svaret hittades, tid och tokens. Inte svaret och inte bitarnas text: de
-- finns i indexet och kan återskapas. Sparas i 90 dagar, sedan raderar pg_cron.
--
-- REVERT:
--   SELECT cron.unschedule('purge-document-questions');
--   DROP TABLE IF EXISTS public.document_questions;

CREATE TABLE IF NOT EXISTS public.document_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  asked_by uuid,
  question text NOT NULL,
  found boolean NOT NULL,
  chunk_ids uuid[] NOT NULL DEFAULT '{}',
  cited_chunk_ids uuid[] NOT NULL DEFAULT '{}',
  model text,
  latency_ms int,
  tokens_in int,
  tokens_out int,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_questions_project_idx ON public.document_questions (project_id, created_at DESC);

ALTER TABLE public.document_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners read their project's document questions" ON public.document_questions;
CREATE POLICY "Owners read their project's document questions" ON public.document_questions
  FOR SELECT TO authenticated
  USING (public.user_owns_project(project_id));

DO $$
BEGIN
  PERFORM cron.unschedule('purge-document-questions')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-document-questions');
  PERFORM cron.schedule(
    'purge-document-questions',
    '17 4 * * *',
    $cron$DELETE FROM public.document_questions WHERE created_at < now() - interval '90 days'$cron$
  );
END $$;
