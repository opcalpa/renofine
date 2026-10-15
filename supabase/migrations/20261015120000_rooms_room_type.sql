-- What kind of room a room is (bedroom, kitchen, bathroom, balcony, ...).
-- Written by the planner: the type chosen in the naming dialog or Golvdetaljer,
-- else the one guessed from the name and the fixtures (utils/roomType.ts).
-- English keys; translated at display. Nullable: rooms without a drawing have none.
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS room_type text;

COMMENT ON COLUMN public.rooms.room_type IS
  'bedroom | living | kitchen | bathroom | wc | laundry | hall | storage | balcony | other. What it means: roomRules in the app.';
