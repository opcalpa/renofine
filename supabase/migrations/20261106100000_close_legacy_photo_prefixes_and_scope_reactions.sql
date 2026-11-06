-- Two leftovers from the night sweep (cards storage-insert-open-for-legacy-photo-prefixes,
-- comment-reactions-select-is-not-actually-scoped).
--
-- 1. project-files INSERT had a third branch: any signed-in user could upload
--    under task-photos/, material-photos/ and room-photos/. No code writes
--    there any more (everything goes under projects/<id>/) and no read policy
--    reaches those prefixes, so the branch was write-only storage for anyone
--    with an account. One file lies there (Feb 2026); it is left as is.
--
-- 2. comment_reactions SELECT was USING (true) for every signed-in user. Now a
--    reaction is visible when its comment is: the EXISTS runs under the
--    caller's own RLS on comments, so it means exactly "comments you may see".
--    comments' policies reach profiles/projects, none reach comment_reactions,
--    so there is no cycle. Own reactions stay visible regardless.
--
-- Revert: recreate the two policies from 20260319140000 and 20260903082220.

DROP POLICY IF EXISTS "Project members can upload files" ON storage.objects;
CREATE POLICY "Project members can upload files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = 'projects'
    AND (
      EXISTS (
        SELECT 1 FROM projects p
        JOIN profiles pr ON pr.id = p.owner_id
        WHERE p.id = ((storage.foldername(objects.name))[2])::uuid
          AND pr.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM project_shares ps
        JOIN profiles pr ON pr.id = ps.shared_with_user_id
        WHERE ps.project_id = ((storage.foldername(objects.name))[2])::uuid
          AND pr.user_id = auth.uid()
          AND ps.files_access = ANY (ARRAY['view', 'edit'])
      )
    )
  );

DROP POLICY IF EXISTS "Users can view reactions on accessible comments" ON public.comment_reactions;
CREATE POLICY "Users can view reactions on accessible comments" ON public.comment_reactions
  FOR SELECT TO authenticated
  USING (
    user_id = get_user_profile_id()
    OR EXISTS (SELECT 1 FROM public.comments c WHERE c.id = comment_reactions.comment_id)
  );
