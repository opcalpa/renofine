-- _project_data_masked is the internal half of the masking RPCs: it reads the
-- project without an access check and lets the caller pick the mode, so
-- p_mode = 'full' unlocks budget, spent and contract value. The public
-- wrappers (get_project_overview/_tasks/_materials/_as_persona) check access,
-- derive the mode and write access_log; they are SECURITY DEFINER and keep
-- calling it as their owner. Only the direct PostgREST door closes here.
-- Card: intern-maskningsfunktion-ar-anropbar-av-anon.

REVOKE EXECUTE ON FUNCTION public._project_data_masked(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
