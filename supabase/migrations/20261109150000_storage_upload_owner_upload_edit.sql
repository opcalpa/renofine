-- Uploading project files follows the same levels as the app: the owner, "Kan ladda upp" (upload) and "Kan ändra" (edit)
-- (BACKLOG storage-upload-view-2026-11-09, Calle 9 nov).
--
-- Before: "Project members can upload files" (20260319140000) let in files_access view and edit. So someone who may only
-- see the files could upload anywhere under projects/<id>/ straight to the Storage API (the app hides the button), and a
-- share with "upload", which the role editor offers and the collaborator preset sets, was refused. That rule was opened
-- 19 March so a view share could upload a plan background; Calle 9 nov: view uploads no files, not even the background;
-- whoever needs to change the underlay gets the collaborator role.
--
-- Now: under projects/<id>/... the owner, and shares with files_access upload or edit. A view share may still add photos to
-- a conversation (projects/<id>/comment-images/ and dm-images/: the job thread, the chat, direct messages), since a client or
-- a craftsman with view writes in the thread (Calle 9 nov). my_upload_project_ids(with_view) is the set, ARRAY(SELECT ...)
-- an initplan computed once per statement (as the read rule, 20261109120000). Anything outside projects/<id>/ stays refused,
-- and the public demo stays closed, as before. UPDATE and DELETE are untouched (owner and edit).
--
-- "Kan ladda upp" also sees the files: the levels are a ladder (none < view < upload < edit), but the read rule only knew
-- view and edit, so an upload share could add files it could not see. my_file_project_ids() and user_can_view_project_files()
-- now read upload as well. 0 shares had upload on 9 nov, so nobody's reading changes today.
--
-- Shares that work in the project (edit jobs, log purchases, edit the plan) but had files "view" move to "upload": they add
-- photos to jobs and rooms and receipts to purchases, which the app gates on the job or purchase right, not on files
-- (Calle 9 nov: the subcontractor gets "Kan ladda upp"). 5 contractor shares on 9 nov; view stays for clients and reviewers.
-- The presets in TeamManagement and the invite wizard give the same from now on.
--
-- Revert:
--   DROP POLICY IF EXISTS "Project members can upload files" ON storage.objects;
--   then recreate it from 20260319140000_fix_storage_insert_allow_project_members.sql;
--   DROP FUNCTION IF EXISTS public.my_upload_project_ids(boolean);
--   recreate my_file_project_ids() and user_can_view_project_files() with files_access IN ('view', 'edit');
--   the moved shares are not moved back automatically (their ids are in the commit message).

CREATE OR REPLACE FUNCTION public.my_upload_project_ids(with_view boolean)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.id FROM projects p
  WHERE p.owner_id = get_user_profile_id()
  UNION
  SELECT ps.project_id FROM project_shares ps
  WHERE ps.shared_with_user_id = get_user_profile_id()
    AND (ps.files_access IN ('upload', 'edit') OR (with_view AND ps.files_access = 'view'));
$$;

REVOKE ALL ON FUNCTION public.my_upload_project_ids(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_upload_project_ids(boolean) TO authenticated;

DROP POLICY IF EXISTS "Project members can upload files" ON storage.objects;
CREATE POLICY "Project members can upload files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND (storage.foldername(name))[1] = 'projects'
    AND (
      (storage.foldername(name))[2] = ANY (ARRAY(SELECT id::text FROM public.my_upload_project_ids(false) AS id))
      OR (
        (storage.foldername(name))[3] IN ('comment-images', 'dm-images')
        AND (storage.foldername(name))[2] = ANY (ARRAY(SELECT id::text FROM public.my_upload_project_ids(true) AS id))
      )
    )
  );

-- Reading follows the ladder: upload sees what view sees.
CREATE OR REPLACE FUNCTION public.my_file_project_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.id FROM projects p
  WHERE p.owner_id = get_user_profile_id() OR p.project_type = 'public_demo'
  UNION
  SELECT ps.project_id FROM project_shares ps
  WHERE ps.shared_with_user_id = get_user_profile_id()
    AND ps.files_access IN ('view', 'upload', 'edit');
$$;

CREATE OR REPLACE FUNCTION public.user_can_view_project_files(file_path text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_project_id UUID;
  v_entity_id UUID;
  v_path_parts TEXT[];
BEGIN
  v_path_parts := string_to_array(file_path, '/');

  -- Handle projects/{project_id}/... paths
  IF array_length(v_path_parts, 1) >= 3 AND v_path_parts[1] = 'projects' THEN
    BEGIN
      v_project_id := v_path_parts[2]::UUID;
    EXCEPTION WHEN OTHERS THEN
      RETURN FALSE;
    END;

  -- Handle material-photos/{material_id}/... paths
  ELSIF array_length(v_path_parts, 1) >= 2 AND v_path_parts[1] = 'material-photos' THEN
    BEGIN
      v_entity_id := v_path_parts[2]::UUID;
      SELECT project_id INTO v_project_id FROM public.materials WHERE id = v_entity_id;
      IF v_project_id IS NULL THEN
        RETURN FALSE;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RETURN FALSE;
    END;

  -- Handle task-photos/{task_id}/... paths
  ELSIF array_length(v_path_parts, 1) >= 2 AND v_path_parts[1] = 'task-photos' THEN
    BEGIN
      v_entity_id := v_path_parts[2]::UUID;
      SELECT project_id INTO v_project_id FROM public.tasks WHERE id = v_entity_id;
      IF v_project_id IS NULL THEN
        RETURN FALSE;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RETURN FALSE;
    END;

  -- Handle room-photos/{room_id}/... paths
  ELSIF array_length(v_path_parts, 1) >= 2 AND v_path_parts[1] = 'room-photos' THEN
    BEGIN
      v_entity_id := v_path_parts[2]::UUID;
      SELECT project_id INTO v_project_id FROM public.rooms WHERE id = v_entity_id;
      IF v_project_id IS NULL THEN
        RETURN FALSE;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RETURN FALSE;
    END;

  ELSE
    RETURN FALSE;
  END IF;

  -- Check if user is owner, has any files access, or it's a public demo project
  RETURN EXISTS (
    SELECT 1 FROM public.projects
    WHERE id = v_project_id AND (
      owner_id = get_user_profile_id()
      OR project_type = 'public_demo'
    )
  ) OR EXISTS (
    SELECT 1 FROM public.project_shares
    WHERE project_id = v_project_id
    AND shared_with_user_id = get_user_profile_id()
    AND files_access IN ('view', 'upload', 'edit')
  );
END;
$function$;

-- Those who work in the project add photos and receipts: files view -> upload.
UPDATE public.project_shares
SET files_access = 'upload'
WHERE files_access = 'view'
  AND (tasks_access = 'edit' OR purchases_access IN ('create', 'edit') OR space_planner_access = 'edit');
