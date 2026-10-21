-- The room trigger reads millimetre rows (schema_version 2) before the save writes any
-- (granskningens beslut 3, steg 3; docs/enheter-mm-inventering-2026-10-21.md).
--
-- rooms.floor_plan_position stays in world units (1 = 10 mm): useRoomForm, roomPlacement,
-- roomTableSync and RoomHeroV2 read it that way. A version 2 row's points are divided by
-- 10 on the way in; a version 1 row is copied as before. Nothing writes version 2 yet,
-- so this changes no stored value today.

CREATE OR REPLACE FUNCTION public.jsonb_scale_numbers(p_value jsonb, p_divisor numeric)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE jsonb_typeof(p_value)
    WHEN 'number' THEN to_jsonb((p_value::text)::numeric / p_divisor)
    WHEN 'array' THEN COALESCE(
      (SELECT jsonb_agg(public.jsonb_scale_numbers(e, p_divisor) ORDER BY i)
       FROM jsonb_array_elements(p_value) WITH ORDINALITY AS a(e, i)),
      '[]'::jsonb)
    WHEN 'object' THEN COALESCE(
      (SELECT jsonb_object_agg(k, public.jsonb_scale_numbers(v, p_divisor))
       FROM jsonb_each(p_value) AS o(k, v)),
      '{}'::jsonb)
    ELSE p_value
  END
$$;

-- A shape row's points in world units, whatever version the row was written in.
CREATE OR REPLACE FUNCTION public.shape_points_in_world(p_points jsonb, p_version integer)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN COALESCE(p_version, 1) >= 2 THEN public.jsonb_scale_numbers(p_points, 10) ELSE p_points END
$$;

CREATE OR REPLACE FUNCTION public.sync_room_floor_plan_position()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_points JSONB;
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.room_id IS NOT NULL AND NEW.shape_type = 'room' THEN
      v_points := public.shape_points_in_world(NEW.shape_data->'points', NEW.schema_version);
      IF v_points IS NOT NULL THEN
        UPDATE rooms
        SET floor_plan_position = jsonb_build_object('points', v_points)
        WHERE id = NEW.room_id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- DELETE: clear the room's position when its last room shape goes.
  IF TG_OP = 'DELETE' THEN
    IF OLD.room_id IS NOT NULL AND OLD.shape_type = 'room' THEN
      IF NOT EXISTS (
        SELECT 1 FROM floor_map_shapes
        WHERE room_id = OLD.room_id
        AND shape_type = 'room'
        AND id != OLD.id
      ) THEN
        UPDATE rooms
        SET floor_plan_position = NULL
        WHERE id = OLD.room_id;
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;
