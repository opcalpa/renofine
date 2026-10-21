-- mm-bytet steg 4: the save writes schema_version 2 (millimetres) from now on.
--
-- The app has no "new version, reload" prompt, so a tab opened before the switch still runs code
-- that reads every row as world units: a version 2 row loads ten times too big, and saving it
-- would write those numbers back as version 1 and make the wrong size permanent. A row once in
-- millimetres is never rewritten as version 1: that save is refused, the old tab shows
-- "Inte sparat", and a reload gives the person the new code. Nothing in the new code writes 1
-- over 2 (shapeToRow, the keepalive flush and the plan copy keep or raise the version).

CREATE OR REPLACE FUNCTION public.floor_map_shapes_keep_mm()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(OLD.schema_version, 1) >= 2 AND COALESCE(NEW.schema_version, 1) < 2 THEN
    RAISE EXCEPTION 'floor_map_shapes %: a millimetre row (version %) cannot be rewritten as version %; reload the page',
      OLD.id, OLD.schema_version, NEW.schema_version
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_floor_map_shapes_keep_mm ON public.floor_map_shapes;
CREATE TRIGGER trg_floor_map_shapes_keep_mm
BEFORE UPDATE ON public.floor_map_shapes
FOR EACH ROW
EXECUTE FUNCTION public.floor_map_shapes_keep_mm();
