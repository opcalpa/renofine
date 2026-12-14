/**
 * Foton fyller rummet (BACKLOG photos-fill-the-room-2026-11-26): one phone photo of a home, read against
 * the plan already drawn, in the planner's own words. The edge function `read-room-photos` and the eval
 * `evals/run-room-photos.mjs` both read this file, so the gate measures the prompt that ships.
 *
 * Plain TypeScript without Deno imports: Node 24 strips the types when the eval imports it.
 */

/** The library's words for what stands in a room (electrics, doors and windows are drawn otherwise). */
export const ROOM_PHOTO_LIBRARY = [
  'furniture_bed_double', 'furniture_bed_single', 'furniture_sofa_3', 'sofa_3seat', 'furniture_armchair', 'furniture_chair',
  'furniture_coffee_table', 'furniture_dining_table', 'table_round', 'furniture_desk', 'furniture_bookshelf', 'furniture_tv_bench',
  'furniture_wardrobe', 'base_cabinet', 'wall_cabinet', 'tall_cabinet', 'tall_cabinet_oven', 'pantry_cabinet',
  'fridge_freezer', 'refrigerator', 'freezer', 'dishwasher', 'oven', 'cooktop', 'stove_4burner', 'range_hood', 'microwave',
  'kitchen_sink', 'sink_kitchen', 'plumbing_toilet', 'plumbing_toilet_wall_hung', 'plumbing_flush_plate', 'plumbing_sink',
  'plumbing_basin_inset', 'plumbing_vanity', 'plumbing_vanity_double', 'plumbing_mirror', 'plumbing_mirror_lit',
  'plumbing_bathtub', 'plumbing_bathtub_built_in', 'plumbing_shower', 'plumbing_shower_set', 'plumbing_rain_shower',
  'plumbing_towel_rail', 'plumbing_floor_drain', 'plumbing_washing_machine', 'drying_cabinet', 'hvac_radiator',
  'hvac_radiator_cover', 'structure_fireplace', 'structure_fireplace_corner', 'structure_chimney', 'structure_pillar',
  'ceiling_lamp', 'ceiling_light', 'pendant_lamp', 'wall_lamp', 'downlight', 'spot_track', 'spotlight',
] as const;

export const FLOOR_MATERIALS = ['wood_parquet', 'wood_plank', 'laminate', 'carpet', 'stone_tile', 'ceramic_tile', 'mosaic', 'vinyl', 'concrete', 'unknown'] as const;
export const FLOOR_PATTERNS = ['herringbone', 'chevron', 'plank', 'tile_grid', 'mosaic', 'textile', 'none', 'unknown'] as const;
export const WALL_FINISHES = ['paint', 'tile', 'mosaic', 'wallpaper', 'panel', 'unknown'] as const;
export const CERTAINTY = ['sure', 'likely', 'guess'] as const;
export const CONNECTION_KINDS = ['door', 'passage', 'glass_partition', 'balcony_door'] as const;
export const KEEP = ['twin', 'ask', 'clutter'] as const;

type Certainty = (typeof CERTAINTY)[number];
export interface PhotoColor { hex: string; name: string; certainty: Certainty }
/**
 * `standsIn`: "here" for a thing in the room the photo is taken in, else the plan room it is seen in through a door
 * or an opening (beslut 12 dec importens steg (B): the hall got the bedroom's bed, armchair and sofa from three hall
 * photos, 6 of 119 library things in Gotlandsgatan's 34). Optional: answers recorded before it lack it.
 */
export interface RoomPhotoItem { label: string; libraryId: (typeof ROOM_PHOTO_LIBRARY)[number] | 'none'; count: number; keep: (typeof KEEP)[number]; standsIn?: string; color?: PhotoColor | null }
export interface RoomPhotoAnswer {
  room: { planRoom: string; alternatives: string[]; use: string; why: string };
  floor: { material: (typeof FLOOR_MATERIALS)[number]; pattern: (typeof FLOOR_PATTERNS)[number]; color: PhotoColor; certainty: Certainty };
  walls: { finish: (typeof WALL_FINISHES)[number]; height: 'full' | 'half' | 'unknown'; color: PhotoColor; aboveColor: PhotoColor | null };
  ceiling: { color: PhotoColor };
  worktop: { material: 'stone' | 'wood' | 'laminate' | 'steel' | 'unknown'; color: PhotoColor } | null;
  cabinetFronts: { color: PhotoColor } | null;
  items: RoomPhotoItem[];
  connections: { toRoom: string; kind: (typeof CONNECTION_KINDS)[number]; where: string }[];
  questions: string[];
}

/** What the app knows of the plan before the photos: the same shape the eval's facit gives. */
export interface PlanRoomForPhotos { name: string; areaM2: number; floor?: string; drawn: string[] }

const color = {
  type: 'object',
  properties: {
    hex: { type: 'string', description: '#RRGGBB as the surface looks in even daylight, corrected for warm lamps and shadow' },
    name: { type: 'string', description: 'Swedish everyday colour name, e.g. "bruten vit", "varm gråbeige"' },
    certainty: { enum: CERTAINTY },
  },
  required: ['hex', 'name', 'certainty'],
};

const SCHEMA_LOOSE = {
  type: 'object',
  properties: {
    room: {
      type: 'object',
      properties: {
        planRoom: { type: 'string', description: 'The plan room this photo is taken IN (exact name from the list), or "okänt". Not a room only seen through a door.' },
        alternatives: { type: 'array', items: { type: 'string' }, description: 'Other plan rooms it could equally be, when the photo cannot tell them apart' },
        use: { type: 'string', description: 'What the room is used as, in Swedish (sovrum, barnrum, badrum …)' },
        why: { type: 'string' },
      },
      required: ['planRoom', 'alternatives', 'use', 'why'],
    },
    floor: { type: 'object', properties: { material: { enum: FLOOR_MATERIALS }, pattern: { enum: FLOOR_PATTERNS }, color, certainty: { enum: CERTAINTY } }, required: ['material', 'pattern', 'color', 'certainty'] },
    walls: {
      type: 'object',
      properties: {
        finish: { enum: WALL_FINISHES },
        height: { enum: ['full', 'half', 'unknown'], description: 'How high a tile or mosaic finish goes' },
        color,
        aboveColor: { anyOf: [color, { type: 'null' }], description: 'Paint above a half-height tile finish, else null' },
      },
      required: ['finish', 'height', 'color', 'aboveColor'],
    },
    ceiling: { type: 'object', properties: { color }, required: ['color'] },
    worktop: { anyOf: [{ type: 'object', properties: { material: { enum: ['stone', 'wood', 'laminate', 'steel', 'unknown'] }, color }, required: ['material', 'color'] }, { type: 'null' }], description: 'The kitchen worktop when one shows, else null' },
    cabinetFronts: { anyOf: [{ type: 'object', properties: { color }, required: ['color'] }, { type: 'null' }], description: 'Kitchen or built-in cabinet fronts when they show, else null' },
    items: {
      type: 'array',
      description: 'Every noticeable thing in the photo: furniture, fixtures, lamps, rugs, curtains, and the loose stuff.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Swedish, what it is (dubbelsäng, flyttkartong …)' },
          libraryId: { enum: [...ROOM_PHOTO_LIBRARY, 'none'], description: 'The planner library object it is, or "none" when the library has no such thing' },
          count: { type: 'integer' },
          keep: { enum: KEEP, description: 'twin = belongs in a digital twin of the home (furniture, fixtures, built-ins, rugs, curtains); clutter = loose stuff that moves (boxes, clothes, toys, bags, dishes, laundry); ask = could be either (art, plants, instruments, table lamps)' },
          standsIn: { type: 'string', description: '"here" when the thing stands in the room the photo is taken in; the plan room it stands in (exact name) when it is only seen through a door or an opening into another room; "okänt" when that room is not on the plan' },
        },
        required: ['label', 'libraryId', 'count', 'keep', 'standsIn'],
      },
    },
    connections: {
      type: 'array',
      description: 'Every way out of this room that the photo shows into another room or outside: a door, an open passage without a door (also one with only a curtain), an interior glass partition/window between two rooms, a balcony door. So the plan can be walked through.',
      items: {
        type: 'object',
        properties: {
          toRoom: { type: 'string', description: 'The plan room it leads to (exact name), or "okänt"' },
          kind: { enum: CONNECTION_KINDS },
          where: { type: 'string', description: 'Swedish, where it sits as seen in the photo ("till vänster om glaspartiet")' },
        },
        required: ['toRoom', 'kind', 'where'],
      },
    },
    questions: { type: 'array', items: { type: 'string' }, description: 'What to ask the owner, in Swedish, for what a photo cannot tell: a near-white that may be off-white, a material under the surface (wool or synthetic carpet), two rooms that look alike, whether two walls in different light are the same paint.' },
  },
  required: ['room', 'floor', 'walls', 'ceiling', 'worktop', 'cabinetFronts', 'items', 'connections', 'questions'],
};

/** Structured outputs want every object closed and every key required. */
function strict(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strict);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, strict(v)]));
  if (out.type === 'object' && out.properties) {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties as object);
  }
  return out;
}

export const ROOM_PHOTO_SCHEMA = strict(SCHEMA_LOOSE);

export function buildRoomPhotoSystem(rooms: PlanRoomForPhotos[]): string {
  const planText = rooms
    .map((r) => `- ${r.name}: ${r.areaM2} m²${r.floor ? `, golv satt till ${r.floor}` : ''}${r.drawn.length ? `, ritat: ${r.drawn.join(', ')}` : ''}`)
    .join('\n');
  return `You help a home owner turn phone photos of their home into a digital twin in a floor planner. The plan is already drawn; this is what it holds:
${planText || '- (no rooms drawn yet)'}

For ONE photo, say which plan room it is taken in and describe what the planner can draw: floor, walls, ceiling, worktop and cabinet fronts where there are any, and the things in the room. Rules:
- Match the room by what it holds and its size, not by its name: plan names are often just "Rum 2".
- A floor already set in the plan may be wrong or a placeholder: never let it alone decide the room. When two or three rooms fit the photo equally, name the likeliest and list the others in alternatives.
- Colours: give the colour the surface really has, correcting for warm lamps, daylight and shadow. A photo cannot tell white from a subtle off-white or two close tones apart: then set certainty "guess" and ask.
- Things: say where each stands: "here", or the plan room it is seen in through a door or an opening; never put a thing in the room the photo is taken in only because it shows. Use the library id when the library has that thing; "none" when it does not (a TV on the wall, a rug, a curtain). Mark loose stuff as clutter: a twin holds what stays when you move the boxes out.
- Openings: list every door, open passage, interior glass partition and balcony door the photo shows, and which room it leads to, so the owner can walk through the whole home in the planner.
- Never guess measurements. Ask, in Swedish, only what changes the drawing.`;
}

export const ROOM_PHOTO_MODEL = 'claude-sonnet-5-5';
export const ANTHROPIC_VERSION = '2023-06-01';

/** The one call, shared so the eval measures exactly what the function sends. */
export function roomPhotoRequest(model: string, rooms: PlanRoomForPhotos[], jpegBase64: string) {
  return {
    model,
    max_tokens: 16000,
    system: buildRoomPhotoSystem(rooms),
    output_config: { format: { type: 'json_schema', schema: ROOM_PHOTO_SCHEMA } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpegBase64 } },
          { type: 'text', text: 'Describe this photo.' },
        ],
      },
    ],
  };
}
