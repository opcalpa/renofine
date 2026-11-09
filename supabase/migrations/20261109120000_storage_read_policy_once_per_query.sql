-- Reading project files asks "which projects may I see?" once per query, not once per file
-- (BACKLOG storage-rls-cpu-2026-11-09).
--
-- Measured 9 nov in prod: storage.search on a project root took 2 ms as postgres and 90 ms as the signed-in
-- owner. The read policy called user_can_view_project_files(name), a plpgsql security definer function that runs
-- get_user_profile_id() twice, for every object the search touches (0.17 ms each). storage.search was the
-- heaviest query in the database (7 702 calls, mean 382 ms).
--
-- Same answer as before, for every path:
--   projects/<id>/...  -> <id> is a project the viewer owns, a public demo, or one shared with files_access
--                         view/edit: my_file_project_ids(), the same set the document index reads (20261103200000).
--                         ARRAY(SELECT ...) is an initplan, computed once per statement.
--   anything else      -> user_can_view_project_files(name) as before (material-, task-, room-photos/<id>/...).
-- Ids in paths are lowercase uuids (406 of 406 checked 9 nov); the old function cast them to uuid.
--
-- Revert:
--   DROP POLICY IF EXISTS "Project members can view files" ON storage.objects;
--   CREATE POLICY "Project members can view files" ON storage.objects FOR SELECT TO authenticated
--     USING (bucket_id = 'project-files' AND public.user_can_view_project_files(name));

DROP POLICY IF EXISTS "Project members can view files" ON storage.objects;
CREATE POLICY "Project members can view files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'project-files'
    AND (
      (name LIKE 'projects/%/%' AND split_part(name, '/', 2) = ANY (ARRAY(SELECT id::text FROM public.my_file_project_ids() AS id)))
      OR (name NOT LIKE 'projects/%/%' AND public.user_can_view_project_files(name))
    )
  );
