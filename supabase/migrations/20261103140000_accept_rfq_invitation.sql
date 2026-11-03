-- A builder who says yes to a homeowner's quote request gets the scope in a project of his own
-- (nattprovet 3 nov, nattprov-offertforfragan-ger-ingen-atkomst).
--
-- The clone used to run in the browser as the builder, who has no share on the homeowner's project
-- by design, so reading it was refused, the clone failed and the invitation was already marked
-- accepted: the link was spent and he had nothing. This function checks the token and the address,
-- copies project, rooms and tasks (scope only, no prices) and only then marks the invitation
-- accepted. A second call returns the project the first one made.

CREATE OR REPLACE FUNCTION public.accept_rfq_invitation(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inv project_invitations%ROWTYPE;
  v_profile_id uuid;
  v_email text := lower(coalesce(auth.jwt()->>'email', ''));
  v_src projects%ROWTYPE;
  v_new uuid;
  v_room record;
  v_room_map jsonb := '{}'::jsonb;
  v_new_room uuid;
BEGIN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv FROM project_invitations
  WHERE token IS NOT NULL AND token = p_token
    AND coalesce(permissions_snapshot->>'role_type', role_type) = 'rfq_builder'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invitation_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Same rule as the page: the address the request went to, Gmail +aliases counted as one.
  IF regexp_replace(v_email, '\+[^@]*@', '@')
     <> regexp_replace(lower(coalesce(v_inv.email, v_inv.invited_email)), '\+[^@]*@', '@') THEN
    RAISE EXCEPTION 'wrong_account' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_profile_id FROM profiles WHERE user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_new FROM projects
  WHERE source_rfq_project_id = v_inv.project_id AND owner_id = v_profile_id
  ORDER BY created_at LIMIT 1;
  IF v_new IS NOT NULL THEN
    RETURN v_new;
  END IF;

  IF v_inv.status <> 'pending' OR v_inv.expires_at <= now() THEN
    RAISE EXCEPTION 'invitation_not_pending' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_src FROM projects WHERE id = v_inv.project_id;

  INSERT INTO projects (name, description, address, postal_code, city, project_type, start_date,
                        finish_goal_date, property_designation, owner_id, status, source_rfq_project_id)
  VALUES (v_src.name, v_src.description, v_src.address, v_src.postal_code, v_src.city, v_src.project_type,
          v_src.start_date, v_src.finish_goal_date, v_src.property_designation, v_profile_id, 'planning', v_src.id)
  RETURNING id INTO v_new;

  FOR v_room IN
    SELECT id, name, dimensions, description, floor_plan_position FROM rooms
    WHERE project_id = v_src.id ORDER BY created_at
  LOOP
    INSERT INTO rooms (project_id, name, dimensions, description, floor_plan_position)
    VALUES (v_new, v_room.name, v_room.dimensions, v_room.description, v_room.floor_plan_position)
    RETURNING id INTO v_new_room;
    v_room_map := v_room_map || jsonb_build_object(v_room.id::text, v_new_room);
  END LOOP;

  INSERT INTO tasks (project_id, created_by_user_id, title, description, room_id, room_ids, cost_center, status)
  SELECT v_new, v_profile_id, t.title, t.description,
         (v_room_map->>t.room_id::text)::uuid,
         CASE WHEN t.room_ids IS NULL THEN NULL ELSE ARRAY(
           SELECT v_room_map->>r FROM unnest(t.room_ids) r WHERE v_room_map ? r
         ) END,
         t.cost_center, 'to_do'
  FROM tasks t WHERE t.project_id = v_src.id ORDER BY t.created_at;

  UPDATE project_invitations SET status = 'accepted', accepted_at = now() WHERE id = v_inv.id;

  -- He came to price a job: skip the welcome that asks who he is, but never overwrite an answer he gave.
  UPDATE profiles
  SET onboarding_welcome_completed = true,
      is_professional = CASE WHEN onboarding_user_type IS NULL THEN true ELSE is_professional END,
      onboarding_user_type = coalesce(onboarding_user_type, 'contractor')
  WHERE id = v_profile_id;

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_rfq_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_rfq_invitation(text) TO authenticated;
