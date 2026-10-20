-- "Ingen tyst dataförlust" (granskningen 2026-10-20, DATA-02 + beslut 2).
--
-- 1. schema_version on floor_map_shapes: which shape contract a row was written
--    with. 1 = today's world units; 2 will be millimetres (v1 retirement), read
--    and converted at load instead of a big data migration.
-- 2. Deleting a room from the rooms list deletes only the room's own polygon.
--    Every other shape that pointed at the room (objects, freehand marks) keeps
--    its place on the plan and just loses the link. Before this, the FK was
--    ON DELETE CASCADE, so the furniture went with the room.
--
-- Revert SQL:
-- DROP TRIGGER IF EXISTS trg_rooms_delete_room_polygon ON public.rooms;
-- DROP FUNCTION IF EXISTS public.delete_room_polygon_on_room_delete();
-- ALTER TABLE public.floor_map_shapes
--   DROP CONSTRAINT floor_map_shapes_room_id_fkey,
--   ADD CONSTRAINT floor_map_shapes_room_id_fkey
--     FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;
-- ALTER TABLE public.floor_map_shapes DROP COLUMN IF EXISTS schema_version;

ALTER TABLE public.floor_map_shapes
  ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.delete_room_polygon_on_room_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  -- Unlink first, then delete: deleting a linked polygon fires
  -- sync_room_floor_plan_position, which would UPDATE the very rooms row
  -- being deleted ("tuple to be deleted was already modified").
  SELECT array_agg(id) INTO v_ids
  FROM public.floor_map_shapes
  WHERE room_id = OLD.id AND shape_type = 'room';
  IF v_ids IS NOT NULL THEN
    UPDATE public.floor_map_shapes SET room_id = NULL WHERE id = ANY (v_ids);
    DELETE FROM public.floor_map_shapes WHERE id = ANY (v_ids);
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_rooms_delete_room_polygon ON public.rooms;
CREATE TRIGGER trg_rooms_delete_room_polygon
  BEFORE DELETE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.delete_room_polygon_on_room_delete();

ALTER TABLE public.floor_map_shapes
  DROP CONSTRAINT IF EXISTS floor_map_shapes_room_id_fkey,
  ADD CONSTRAINT floor_map_shapes_room_id_fkey
    FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;
