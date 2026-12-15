/**
 * Foton fyller rummet (BACKLOG photos-fill-the-room-2026-11-26): the answers for one room's photos
 * (read-room-photos, one per photo) become the rows the owner confirms and the questions a photo
 * cannot settle. Pure: no store, no network, so it is unit tested and the desktop can reuse it.
 *
 * What a row may do is bounded by "Import bygger bara det man kan rita själv": the floor, the wall
 * paint, the ceiling, the kitchen's fronts and worktop are fields the room's panels already set by
 * hand; a piece of furniture is a library object. Fixed things (cabinets, appliances, the bath) are
 * never placed from a photo: a fixture in the wrong spot is worse than one drawn on the desktop.
 */
import type { RoomPhotoAnswer, PhotoColor } from '../../../../supabase/functions/_shared/roomPhotos';
import { colourFromLabel } from './labelColour';

export type PhotoRowKind = 'floor' | 'walls' | 'tiles' | 'ceiling' | 'worktop' | 'fronts' | 'item';

export interface PhotoRow {
  id: string;
  kind: PhotoRowKind;
  /** What the photos say, in the model's Swedish ("fiskbensparkett i ek", "dubbelsäng"). */
  label: string;
  hex: string | null;
  colorName: string | null;
  /** Floor: the room panel's material value (parkett, klinker …) and whether it is laid in herringbone. */
  floorMaterial?: string;
  herringbone?: boolean;
  /** Tiles: the wall band's material and how high it goes (full = to the ceiling). */
  bandMaterial?: 'tile' | 'mosaic' | 'panel';
  bandFull?: boolean;
  /** Worktop: the slab material. */
  worktopMaterial?: 'stone' | 'wood' | 'laminate' | 'steel';
  /** Item: the library object and how many to add beyond what the plan already holds. */
  libraryId?: string;
  count?: number;
  /** Ta med, by default for what belongs in a twin. */
  keep: boolean;
  /** The plan already shows it as the photos saw it: unticked, said as already there, still a row to change. */
  same?: boolean;
  /** What the room holds there today, when the row would change it: said beside the row, never overwritten unseen. */
  before?: { label?: string; hex?: string | null };
  /** The owner changed it (Ändra) or added it (Lägg till något vi missade). */
  changed?: boolean;
  addedByUser?: boolean;
}

export interface PhotoQuestionOption {
  label: string;
  value: string;
  hex?: string;
}

export interface PhotoQuestion {
  id: string;
  /** room = which plan room these photos are from; color = a near-white or two close tones. */
  kind: 'room' | 'color';
  /** The row a colour question settles. */
  rowId?: string;
  /** The answer (photo) where the thing asked about shows, by index in the room's answers. */
  photo?: number;
  options: PhotoQuestionOption[];
}

export interface SeenThing {
  libraryId: string;
  count: number;
}

/** A way out of the room the photos saw and the plan may lack: a glass partition or a balcony door. */
export interface SeenConnection {
  kind: 'glass_partition' | 'balcony_door';
  toRoom: string | null;
  where: string;
  /** The photo it was seen in, by index in the room's answers. */
  photo?: number;
}

export interface RoomProposal {
  /** The plan room most photos name, or null when none does. */
  planRoom: string | null;
  rows: PhotoRow[];
  questions: PhotoQuestion[];
  /** Seen, and the plan already holds as many: one summary row, nothing added. */
  alreadyDrawn: SeenThing[];
  /** Seen but fixed (cabinets, appliances, the bath, lamps): one summary row, drawn on the desktop. */
  forDesktop: SeenThing[];
  /** Glass partitions and balcony doors seen, one per kind and room beyond. Doors and passages are drawn already. */
  connections: SeenConnection[];
  /** Tables and rugs the photos call round or oval: the plan's square one is asked about, never changed by itself. */
  roundSeen: { libraryId: string; photo: number }[];
  /**
   * Ways to another room the photos show without a door leaf, at least as often as with one (dom 14 dec § 10.3 C): the
   * plan's door there is asked about, never changed by itself. Only this way round: a drawn passage the photos show
   * with a door is not asked, for a photo's door is too often one into a third room (Gotlandsgatan 09 and 26).
   */
  openSeen: { toRoom: string; where: string; photo: number }[];
}

/**
 * The photo's room names in the plan's own spelling: the model may write "Kök" for the plan's "KÖK" (Gotlandsgatan's
 * saved answers against a new import, 14 dec: no photo found its room and all 34 went to the first room offered).
 * Done once where an answer comes in, so every comparison after it can stay exact.
 */
export function inPlanNames(a: RoomPhotoAnswer, planRooms: string[]): RoomPhotoAnswer {
  const key = (n: string) => n.trim().toLocaleLowerCase('sv');
  const byKey = new Map(planRooms.map((n) => [key(n), n]));
  const plan = (n: string | undefined) => (n && byKey.get(key(n))) ?? n;
  return {
    ...a,
    room: a.room ? { ...a.room, planRoom: plan(a.room.planRoom) as string, alternatives: (a.room.alternatives ?? []).map((n) => plan(n) as string) } : a.room,
    items: (a.items ?? []).map((i) => (i.standsIn ? { ...i, standsIn: plan(i.standsIn) } : i)),
    connections: (a.connections ?? []).map((c) => ({ ...c, toRoom: plan(c.toRoom) as string })),
  };
}

/**
 * The text says the way has no door leaf ("dörröppning utan dörrblad", "öppning utan dörr"). Not "öppen dörröppning"
 * or "ingen dörrblad syns": a door standing wide open looks the same (Gotlandsgatan 12, 18, 26: the bedroom's door).
 */
const NO_LEAF = /utan\s+dörr(blad)?(?!\p{L})|öppning\s+utan\s+dörr|dörrlös/iu;
/** The text names a door leaf ("vit fyllningsdörr", "panelad dörr"), not only an opening ("dörröppning"). */
const LEAF = /\p{L}*dörr(blad)?(?!\p{L})/iu;

/**
 * Is the way the photo shows open, closed by a door, or not said? The kind field alone is not enough: on
 * Gotlandsgatan it said "door" five times of eleven where the text beside it said "utan dörrblad" (measured 14 dec);
 * in home A it was right nine of nine. The text decides when it is clear, the kind field when the text is not.
 */
export function wayIsOpen(c: { kind: string; where?: string }): boolean | null {
  if (c.kind === 'passage') return true;
  if (c.kind !== 'door') return null;
  const where = c.where ?? '';
  if (NO_LEAF.test(where)) return true;
  // "ingen dörrblad syns": the leaf may stand open against the wall, so neither open nor closed.
  if (/ingen\s+dörr(blad)?\s+syns/iu.test(where)) return null;
  return LEAF.test(where) ? false : null;
}

/**
 * The prompt's list still holds five ids of the old library; they mean these. Taken out of the prompt
 * (26 nov, three gate runs) the model kept clutter apart in 5 of 8 rooms instead of 7 of 8, so they stay.
 */
const LEGACY: Record<string, string> = {
  sofa_3seat: 'furniture_sofa_3',
  table_round: 'furniture_dining_table',
  stove_4burner: 'stove',
  sink_kitchen: 'kitchen_sink',
  ceiling_light: 'ceiling_lamp',
};
export const libraryIdOf = (id: string) => LEGACY[id] ?? id;

/**
 * One thing under several library names: the plan's toilet and the photo's wall-hung wc, the photo's rain shower and its
 * shower set. A fixture the plan has under a near name is there already, and two names for one thing are one thing
 * (Gotlandsgatan 13 dec: "ritas på datorn: vägghängd wc" beside the plan's toilet, takdusch + duschset as two).
 */
const FAMILIES: string[][] = [
  ['plumbing_toilet', 'plumbing_toilet_wall_hung'],
  ['plumbing_sink', 'plumbing_basin_inset'],
  ['plumbing_shower', 'plumbing_shower_set', 'plumbing_rain_shower'],
  ['plumbing_mirror', 'plumbing_mirror_lit'],
  ['plumbing_bathtub', 'plumbing_bathtub_built_in'],
  ['kitchen_sink', 'sink_kitchen'],
  // A tall cupboard in a photo is the plan's pantry or cleaning cupboard (Gotlandsgatan: SK and ST drawn, "högskåp" seen).
  ['tall_cabinet', 'pantry_cabinet', 'cleaning_cupboard'],
  ['stove', 'stove_4burner'],
  ['fridge_freezer', 'refrigerator'],
  ['ceiling_lamp', 'ceiling_light', 'pendant_lamp'],
  ['downlight', 'spot_track', 'spotlight'],
  ['structure_fireplace', 'structure_fireplace_corner'],
];
const FAMILY = new Map(FAMILIES.flatMap((f) => f.map((id) => [id, f[0]] as const)));
export const familyOf = (libraryId: string) => FAMILY.get(libraryId) ?? libraryId;

/**
 * A thing that is also its parts (Carl 14 dec): a stove (spis) is a hob on an oven. Drawn, it counts as both; seen in a
 * photo ("stove_4burner", which the model also says for a hob with an oven under it: hem A), it is drawn when the plan
 * has a stove, or a hob and an oven; with only the hob drawn, what is left to draw is the oven, not a second hob.
 * The facit (src/lib/planFacit) keeps counting a stove as a stove: there a stove where the home has a hob and an oven
 * is a real change a person makes.
 */
const PARTS: Record<string, string[]> = { stove: ['cooktop', 'oven'] };
export const partsOf = (libraryId: string): string[] => PARTS[familyOf(libraryId)] ?? [];

/** What is still to draw of `count` seen `libraryId`, given what the plan has (counted by library id). */
export function stillToDraw(libraryId: string, count: number, drawn: Record<string, number>): { libraryId: string; count: number }[] {
  const raw: Record<string, number> = {};
  for (const [id, n] of Object.entries(drawn)) raw[familyOf(id)] = (raw[familyOf(id)] ?? 0) + n;
  const fam = familyOf(libraryId);
  // A family counts what is drawn of it, and every whole that has it as a part (a stove is a hob).
  const have = (f: string) => (raw[f] ?? 0) + Object.entries(PARTS).reduce((n, [whole, parts]) => n + (parts.includes(f) ? raw[whole] ?? 0 : 0), 0);
  const parts = PARTS[fam];
  if (!parts) {
    const n = count - have(fam);
    return n > 0 ? [{ libraryId, count: n }] : [];
  }
  const n = count - (raw[fam] ?? 0);
  if (n <= 0) return [];
  // Parts drawn on their own (not as part of a whole): the plan built it from its parts, so the rest is parts too.
  const loose = (p: string) => have(p) - (raw[fam] ?? 0);
  if (!parts.some((p) => loose(p) > 0)) return [{ libraryId, count: n }];
  return parts.map((p) => ({ libraryId: p, count: n - loose(p) })).filter((t) => t.count > 0);
}

const FLOOR_MATERIAL: Record<string, string | undefined> = {
  wood_parquet: 'parkett',
  wood_plank: 'parkett',
  laminate: 'laminat',
  carpet: 'matta',
  stone_tile: 'sten',
  ceramic_tile: 'klinker',
  mosaic: 'mosaik',
  vinyl: 'vinyl',
  concrete: 'betong',
};

/** Furniture the phone may place: it stands free in the room and is moved on the desktop. */
/** Things to draw, one per library id with the most any of them says: "a stove and an oven" over a drawn hob is one oven. */
export function oncePerLibraryId(things: { libraryId: string; count: number }[]): { libraryId: string; count: number }[] {
  const out = new Map<string, number>();
  for (const t of things) out.set(t.libraryId, Math.max(out.get(t.libraryId) ?? 0, t.count));
  return [...out].map(([libraryId, count]) => ({ libraryId, count }));
}

export function isMovable(libraryId: string): boolean {
  return /^(furniture_|sofa_|table_)/.test(libraryId);
}

/** What can be round (the Form row: Kantig · Rund). A desk or a wardrobe that "looks round" is not asked about. */
const ROUNDABLE = new Set(['furniture_dining_table', 'furniture_coffee_table', 'furniture_rug']);
/** "runt matbord", "Ovalt soffbord", "rund matta": the word, not "rundad" or "runtom". */
const ROUND_WORD = /(?<!\p{L})(rund|runt|runda|oval|ovalt|ovala|round)(?!\p{L})/iu;

export const WHITE = '#F8F8F6';
export const OFF_WHITE = '#ECE8DF';

function majority<T>(xs: (T | null | undefined)[]): T | null {
  const n = new Map<T, number>();
  for (const x of xs) if (x != null) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const hexOk = (h: string | undefined | null): h is string => !!h && /^#[0-9a-f]{6}$/i.test(h);

/** The mean of the colours the photos give: one surface seen in several lights. */
export function meanHex(hexes: (string | null | undefined)[]): string | null {
  const ok = hexes.filter(hexOk);
  if (!ok.length) return null;
  const ch = (i: number) => Math.round(ok.reduce((s, h) => s + parseInt(h.slice(1 + i, 3 + i), 16), 0) / ok.length);
  return '#' + [0, 2, 4].map((i) => ch(i).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Floor and wall band of the same kind of tile. */
function sameTiles(floor: string | undefined, band: PhotoRow['bandMaterial']): boolean {
  return (floor === 'mosaik' && band === 'mosaic') || ((floor === 'klinker' || floor === 'kakel') && band === 'tile');
}

/** Two readings of one colour: close enough that a person would call them the same. */
export function near(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!hexOk(a) || !hexOk(b)) return false;
  const d = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16));
  return Math.hypot(...d) <= 48;
}

/** Perceived lightness 0–100, for "is this a near-white". */
function lightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

function surface(colors: (PhotoColor | null | undefined)[]) {
  const seen = colors.filter((c): c is PhotoColor => !!c);
  return {
    hex: meanHex(seen.map((c) => c.hex)),
    name: majority(seen.map((c) => colorWord(c.name).toLowerCase() || null)),
    guess: seen.some((c) => c.certainty === 'guess'),
  };
}

/** A near-white the photos are unsure of: white or off-white is the owner's to say. */
function whiteQuestion(rowId: string, hex: string | null, guess: boolean, photo = 0): PhotoQuestion | null {
  if (!hex || !guess || lightness(hex) < 88) return null;
  return {
    id: `color:${rowId}`,
    kind: 'color',
    rowId,
    photo,
    options: [
      { label: 'offWhite', value: OFF_WHITE, hex: OFF_WHITE },
      { label: 'white', value: WHITE, hex: WHITE },
    ],
  };
}

/**
 * One room's answers → rows and questions.
 * `drawn` counts the library objects the plan already has in that room, by library id.
 */
type PhotoItem = RoomPhotoAnswer['items'][number];

/**
 * A thing stands in the room its photo is taken in unless the reading says it is seen through a door or an opening
 * into another (beslut 12 dec importens steg (B): three hall photos gave the hall the bedroom's bed, an armchair and
 * the living room's sofa). Answers read before the field have none: they stay where they are.
 */
export function standsHere(item: PhotoItem, photoRoom: string | undefined): boolean {
  const at = item.standsIn?.trim();
  return !at || /^(here|här)$/iu.test(at) || at === photoRoom;
}

/** The things other rooms' photos see standing in `room`, through its door or an opening. */
export function itemsSeenIn(answers: RoomPhotoAnswer[], room: string): PhotoItem[] {
  return answers.filter((a) => a.room?.planRoom !== room).flatMap((a) => (a.items ?? []).filter((i) => i.standsIn?.trim() === room));
}

/** `seen`: things other rooms' photos show standing in this room (`itemsSeenIn`). */
export function proposeRoom(answers: RoomPhotoAnswer[], drawn: Record<string, number>, planRooms: string[], seen: PhotoItem[] = []): RoomProposal {
  const rows: PhotoRow[] = [];
  const questions: PhotoQuestion[] = [];

  // Which room: the photos' majority, asked when they disagree or name alternatives.
  // One photo's passing doubt is not a question; most of them unsure, or not agreeing, is.
  const named = answers.map((a) => a.room?.planRoom).filter((r): r is string => !!r && planRooms.includes(r));
  const planRoom = majority(named);
  const unsure = answers.filter((a) => (a.room?.alternatives ?? []).some((r) => planRooms.includes(r))).length;
  const agree = named.filter((r) => r === planRoom).length === answers.length;
  const candidates = [...new Set([planRoom, ...named, ...answers.flatMap((a) => a.room?.alternatives ?? [])])].filter(
    (r): r is string => !!r && planRooms.includes(r),
  );
  if (!planRoom || !agree || (unsure * 2 > answers.length && candidates.length > 1)) {
    questions.push({ id: 'room', kind: 'room', options: (candidates.length ? candidates : planRooms).map((r) => ({ label: r, value: r })) });
  }

  // Floor: material and laying by majority, colour as the mean of what the photos saw.
  const material = majority(answers.map((a) => a.floor?.material));
  const floorMaterial = material ? FLOOR_MATERIAL[material] : undefined;
  if (floorMaterial) {
    const pattern = majority(answers.map((a) => a.floor?.pattern));
    const c = surface(answers.map((a) => a.floor?.color));
    rows.push({ id: 'floor', kind: 'floor', label: floorMaterial, floorMaterial, herringbone: pattern === 'herringbone' || pattern === 'chevron', hex: c.hex, colorName: c.name, keep: true });
  }

  // Walls: tiles, mosaic or panel become the walls' lower band (Väggdetaljer's "Nedre del"); the paint
  // is what shows above it. A wall tiled to the ceiling has no paint to propose.
  const finish = majority(answers.map((a) => a.walls?.finish));
  const band = finish === 'tile' || finish === 'mosaic' || finish === 'panel' ? finish : null;
  const bandFull = band ? majority(answers.map((a) => a.walls?.height)) !== 'half' : false;
  if (band) {
    const c = surface(answers.filter((a) => a.walls?.finish === band).map((a) => a.walls?.color));
    rows.push({ id: 'tiles', kind: 'tiles', label: c.name ?? '', bandMaterial: band, bandFull, hex: c.hex, colorName: c.name, keep: true });
  }
  // The same tiles on floor and walls (a bathroom's mosaic) were read twice and came out two shades with two
  // names (Carl 26 nov): one material, near one colour, is one thing, with one colour and one name.
  const floorRow = rows.find((r) => r.kind === 'floor');
  const bandRow = rows.find((r) => r.kind === 'tiles');
  if (floorRow && bandRow && sameTiles(floorRow.floorMaterial, bandRow.bandMaterial) && near(floorRow.hex, bandRow.hex)) {
    const hex = meanHex([floorRow.hex, bandRow.hex]);
    const colorName = bandRow.colorName ?? floorRow.colorName;
    Object.assign(floorRow, { hex, colorName });
    Object.assign(bandRow, { hex, colorName, label: colorName ?? '' });
  }
  const walls = surface(answers.map((a) => (band ? a.walls?.aboveColor : a.walls?.finish === 'paint' || !a.walls?.aboveColor ? a.walls?.color : a.walls.aboveColor)));
  if (walls.hex && !(band && bandFull)) {
    rows.push({ id: 'walls', kind: 'walls', label: walls.name ?? '', hex: walls.hex, colorName: walls.name, keep: true });
    const q = whiteQuestion('walls', walls.hex, walls.guess, Math.max(0, answers.findIndex((a) => a.walls?.color?.certainty === 'guess')));
    if (q) questions.push(q);
  }

  const ceiling = surface(answers.map((a) => a.ceiling?.color));
  if (ceiling.hex) rows.push({ id: 'ceiling', kind: 'ceiling', label: ceiling.name ?? '', hex: ceiling.hex, colorName: ceiling.name, keep: true });

  const worktops = answers.map((a) => a.worktop).filter((w): w is NonNullable<RoomPhotoAnswer['worktop']> => !!w);
  const worktopMaterial = majority(worktops.map((w) => w.material));
  if (worktopMaterial && worktopMaterial !== 'unknown') {
    const c = surface(worktops.map((w) => w.color));
    rows.push({ id: 'worktop', kind: 'worktop', label: c.name ?? '', worktopMaterial, hex: c.hex, colorName: c.name, keep: true });
  }

  const fronts = surface(answers.map((a) => a.cabinetFronts?.color));
  if (fronts.hex) {
    rows.push({ id: 'fronts', kind: 'fronts', label: fronts.name ?? '', hex: fronts.hex, colorName: fronts.name, keep: true });
    // The photo where the fronts show, and best the one that made the reading unsure.
    const unsureAt = answers.findIndex((a) => a.cabinetFronts?.color?.certainty === 'guess');
    const q = whiteQuestion('fronts', fronts.hex, fronts.guess, unsureAt >= 0 ? unsureAt : Math.max(0, answers.findIndex((a) => !!a.cabinetFronts)));
    if (q) questions.push(q);
  }

  // Things: one row per library object. A thing in several photos is one thing: the count is the most
  // any one photo shows, never the sum. Loose stuff and what the library lacks stay out.
  // Keyed by family: the photo's rain shower and shower set are one shower, named as first seen.
  const byId = new Map<string, { libraryId: string; count: number; twin: boolean; colour: { hex: string; name: string } | null }>();
  const here = answers.flatMap((a) => (a.items ?? []).filter((i) => standsHere(i, a.room?.planRoom)));
  for (const item of [...here, ...seen]) {
    if (item.libraryId === 'none' || item.keep === 'clutter') continue;
    const libraryId = libraryIdOf(item.libraryId);
    const e = byId.get(familyOf(libraryId)) ?? { libraryId, count: 0, twin: false, colour: null };
    e.count = Math.max(e.count, Math.max(1, item.count || 1));
    // The reading's own colour for the thing, else a colour word in its label (Plan B, readings from before 14 dec).
    const read = item.color?.hex && /^#[0-9a-f]{6}$/i.test(item.color.hex) ? { hex: item.color.hex, name: item.color.name } : null;
    e.colour = e.colour ?? read ?? colourFromLabel(item.label);
    e.twin = e.twin || item.keep === 'twin';
    byId.set(familyOf(libraryId), e);
  }
  const alreadyDrawn: SeenThing[] = [];
  // What is left to draw, one entry per library id: a stove over a drawn hob leaves its oven, and an oven seen on
  // its own is the same oven, so the most either says is the count, never two rows with one id.
  const toDraw = new Map<string, { count: number; twin: boolean; colour: { hex: string; name: string } | null }>();
  for (const e of byId.values()) {
    const rest = stillToDraw(e.libraryId, e.count, drawn);
    if (!rest.length) alreadyDrawn.push({ libraryId: e.libraryId, count: e.count });
    for (const { libraryId, count } of rest) {
      const t = toDraw.get(libraryId);
      toDraw.set(libraryId, t ? { count: Math.max(t.count, count), twin: t.twin || e.twin, colour: t.colour ?? e.colour } : { count, twin: e.twin, colour: e.colour });
    }
  }
  const forDesktop: SeenThing[] = [];
  for (const [libraryId, t] of toDraw) {
    if (!isMovable(libraryId)) forDesktop.push({ libraryId, count: t.count });
    else rows.push({ id: `item:${libraryId}`, kind: 'item', label: libraryId, libraryId, count: t.count, hex: t.colour?.hex ?? null, colorName: t.colour?.name ?? null, keep: t.twin });
  }

  const connections: SeenConnection[] = [];
  answers.forEach((a, photo) => {
    for (const c of a.connections ?? []) {
      if (c.kind !== 'glass_partition' && c.kind !== 'balcony_door') continue;
      const toRoom = planRooms.includes(c.toRoom) ? c.toRoom : null;
      if (connections.some((x) => x.kind === c.kind && x.toRoom === toRoom)) continue;
      connections.push({ kind: c.kind, toRoom, where: c.where, photo });
    }
  });

  const roundSeen: RoomProposal['roundSeen'] = [];
  answers.forEach((a, photo) => {
    for (const item of a.items ?? []) {
      if (!standsHere(item, a.room?.planRoom)) continue;
      const libraryId = libraryIdOf(item.libraryId);
      if (!ROUNDABLE.has(libraryId) || !(item.libraryId === 'table_round' || ROUND_WORD.test(item.label ?? ''))) continue;
      if (!roundSeen.some((r) => r.libraryId === libraryId)) roundSeen.push({ libraryId, photo });
    }
  });

  // Per room beyond: how many photos show the way open and how many a door leaf; asked unless the door wins, for a
  // photo's door is as often one into a third room (Gotlandsgatan 09, the closet door behind the sofa).
  const ways = new Map<string, { open: number; closed: number; where: string; photo: number }>();
  answers.forEach((a, photo) => {
    for (const c of a.connections ?? []) {
      if (!planRooms.includes(c.toRoom)) continue;
      const open = wayIsOpen(c);
      if (open === null) continue;
      const w = ways.get(c.toRoom) ?? { open: 0, closed: 0, where: '', photo: -1 };
      if (open) { w.open++; if (w.photo < 0) { w.where = c.where; w.photo = photo; } } else w.closed++;
      ways.set(c.toRoom, w);
    }
  });
  const openSeen = [...ways].filter(([, w]) => w.open > 0 && w.open >= w.closed).map(([toRoom, w]) => ({ toRoom, where: w.where, photo: w.photo }));

  return { planRoom, rows, questions, alreadyDrawn, forDesktop, connections, roundSeen, openSeen };
}

/** The rows that will change the drawing. */
export function rowsToApply(rows: PhotoRow[]): PhotoRow[] {
  return rows.filter((r) => r.keep);
}

/**
 * What the owner did with the photos' rows, by kind: the signal of where the model misses (a precision it
 * cannot measure itself). Kinds and library ids only, never text.
 */
export function corrections(proposed: PhotoRow[], final: PhotoRow[]) {
  const count = (rows: PhotoRow[]) => rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.kind]: (m[r.kind] ?? 0) + 1 }), {});
  const finalById = new Map(final.map((r) => [r.id, r]));
  const kept = proposed.filter((r) => finalById.get(r.id)?.keep && !finalById.get(r.id)?.changed);
  return {
    proposed: count(proposed),
    kept: count(kept),
    unticked: count(proposed.filter((r) => finalById.has(r.id) && !finalById.get(r.id)!.keep)),
    changed: count(proposed.filter((r) => finalById.get(r.id)?.changed)),
    removed: count(proposed.filter((r) => !finalById.has(r.id))),
    added: final.filter((r) => r.addedByUser).map((r) => r.libraryId ?? r.kind),
  };
}

/** The kind of surface each answer field is, so a change offers its own sort of colour first. */
const SURFACE_COLORS: Record<Exclude<PhotoRowKind, 'item'>, (a: RoomPhotoAnswer) => (PhotoColor | null | undefined)[]> = {
  floor: (a) => [a.floor?.color],
  walls: (a) => [a.walls?.color, a.walls?.aboveColor],
  tiles: (a) => [a.walls?.color],
  ceiling: (a) => [a.ceiling?.color],
  worktop: (a) => [a.worktop?.color],
  fronts: (a) => [a.cabinetFronts?.color],
};
const SEEN_MAX = 6;

/**
 * The colours the photos of THIS room saw, offered first when a colour is changed by hand (Carl 11 dec: 34 photos
 * gave 17 near-alike beiges). The same sort of surface first, then the room's other surfaces; colours a person
 * would call the same are one (by colour, not by name), the most seen first, at most six.
 */
export function seenColors(answers: RoomPhotoAnswer[], opts: { room?: string | null; kind?: PhotoRowKind } = {}): { hex: string; name: string }[] {
  const inRoom = opts.room ? answers.filter((a) => a.room?.planRoom === opts.room) : [];
  const pool = inRoom.length ? inRoom : answers;
  const own = opts.kind && opts.kind !== 'item' ? SURFACE_COLORS[opts.kind] : null;
  const all = (a: RoomPhotoAnswer) => Object.values(SURFACE_COLORS).flatMap((f) => f(a));
  const tally = (pick: (a: RoomPhotoAnswer) => (PhotoColor | null | undefined)[]) => {
    const found: { hex: string; name: string; n: number }[] = [];
    for (const c of pool.flatMap(pick)) {
      const name = c && colorWord(c.name);
      if (!c || !hexOk(c.hex) || !name) continue;
      const same = found.find((f) => near(f.hex, c.hex));
      if (same) same.n++;
      else found.push({ hex: c.hex.toUpperCase(), name, n: 1 });
    }
    return found.sort((a, b) => b.n - a.n);
  };
  const out: { hex: string; name: string }[] = [];
  for (const c of [...(own ? tally(own) : []), ...tally(all)]) {
    if (out.length >= SEEN_MAX) break;
    if (!out.some((o) => near(o.hex, c.hex))) out.push({ hex: c.hex, name: c.name });
  }
  return out;
}

/** A colour's everyday name: the model's parenthesis is material, not colour ("ljus gråbeige (tvättad furu)"). */
export function colorWord(name: string | null | undefined): string {
  const w = (name ?? '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/**
 * What one photo was read as, said while the rest are read (Carl 11 dec: a spinner for 34 photos says nothing):
 * the room, the floor's material in the panel's words, tiles on the walls, and the first things seen. Only
 * what the model answered; a photo of no plan room says so.
 */
export function photoSeen(a: RoomPhotoAnswer, planRooms: string[]): { room: string | null; floor: string | null; wallTiles: 'tile' | 'mosaic' | null; things: string[] } {
  const room = planRooms.includes(a.room?.planRoom) ? a.room.planRoom : null;
  const floor = a.floor && a.floor.material !== 'unknown' ? FLOOR_MATERIAL[a.floor.material] ?? null : null;
  const wallTiles = a.walls?.finish === 'tile' || a.walls?.finish === 'mosaic' ? a.walls.finish : null;
  const things = [...new Set((a.items ?? []).map((i) => i.label?.trim().toLowerCase()).filter((x): x is string => !!x))].slice(0, 3);
  return { room, floor: room ? floor : null, wallTiles: room ? wallTiles : null, things };
}
