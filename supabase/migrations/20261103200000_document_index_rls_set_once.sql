-- "Fråga dina projektdokument": läsrätten på indexet räknas en gång per fråga, inte per rad.
--
-- MÄTT 2026-11-03 (evals/rag-latency.mjs, projektet "RAG-eval latens", 5 000 bitar, som ägare):
-- en ren count(*) på document_chunks tog 1 067 ms och sökningen 1 139 ms på servern. Tiden
-- gick inte till vektorn eller fulltexten utan till policyn: user_can_view_project_files(file_path)
-- är plpgsql som delar sökvägen och slår upp projects + project_shares, en gång PER RAD.
-- Samma fälla som profiles (feedback_profiles_policy_set_once).
--
-- Nu: my_file_project_ids() ger de projekt vars filer användaren får läsa, och policyn är
-- `project_id IN (SELECT …)` som Postgres räknar ut en gång. Samma regel som storage-predikatet
-- (ägare, eller delad med files_access view/edit; public_demo är med för likhetens skull, demot
-- har inga filer). Raderna bär alltid project_id = sökvägens projekt: index-document skriver dem,
-- avvisar sökvägar utanför projektet, och ingen användare har skrivrätt.
--
-- REVERT:
--   DROP POLICY IF EXISTS "Read index rows of projects whose files you can view" ON public.indexed_documents;
--   DROP POLICY IF EXISTS "Read chunks of projects whose files you can view" ON public.document_chunks;
--   CREATE POLICY "Read index rows of files you can view" ON public.indexed_documents
--     FOR SELECT TO authenticated USING (public.user_can_view_project_files(file_path));
--   CREATE POLICY "Read chunks of files you can view" ON public.document_chunks
--     FOR SELECT TO authenticated USING (public.user_can_view_project_files(file_path));
--   DROP FUNCTION IF EXISTS public.my_file_project_ids();

CREATE OR REPLACE FUNCTION public.my_file_project_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id FROM projects p
  WHERE p.owner_id = get_user_profile_id() OR p.project_type = 'public_demo'
  UNION
  SELECT ps.project_id FROM project_shares ps
  WHERE ps.shared_with_user_id = get_user_profile_id()
    AND ps.files_access IN ('view', 'edit');
$$;

COMMENT ON FUNCTION public.my_file_project_ids IS
  'Projekt vars filer användaren får läsa: samma regel som user_can_view_project_files, som en mängd. För policies som ska räknas en gång per fråga.';

REVOKE ALL ON FUNCTION public.my_file_project_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_file_project_ids() TO authenticated;

DROP POLICY IF EXISTS "Read index rows of files you can view" ON public.indexed_documents;
DROP POLICY IF EXISTS "Read index rows of projects whose files you can view" ON public.indexed_documents;
CREATE POLICY "Read index rows of projects whose files you can view" ON public.indexed_documents
  FOR SELECT TO authenticated
  USING (project_id IN (SELECT public.my_file_project_ids()));

DROP POLICY IF EXISTS "Read chunks of files you can view" ON public.document_chunks;
DROP POLICY IF EXISTS "Read chunks of projects whose files you can view" ON public.document_chunks;
CREATE POLICY "Read chunks of projects whose files you can view" ON public.document_chunks
  FOR SELECT TO authenticated
  USING (project_id IN (SELECT public.my_file_project_ids()));
