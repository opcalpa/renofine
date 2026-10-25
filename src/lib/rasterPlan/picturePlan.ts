/**
 * The picture rung of the import ladder (BACKLOG import-doorless-thin-wall-plans,
 * Fable 2026-10-15): a plan read as a PICTURE when the line reader finds no
 * rooms — a sale plan, a screenshot, a photographed sketch, an architect's
 * sheet whose doors are only gaps.
 *
 * Rooms are told apart by their NAMES, not by their walls: one seed per room
 * name, the rooms grow out of the ink (`seedRooms`), the walls come from the
 * PDF import's own builder. The names come from the PDF's text layer when it
 * has one (exact, free) or from the vision model (a screenshot, a photo).
 *
 * Two filters keep the sheet's decoration out, so nothing asks the model more
 * than it can answer: a seed is only a word that IS a room name (or "Rum 3"),
 * and only inside the plan's own cluster of names — "Lazuli", "PLANRITNING"
 * and "RH ca 2300" never become rooms.
 *
 * Scale is a ladder too, best source first: the scale written on a PDF page
 * (1:100), the m² written per room ("Sovrum 1 ca 11 m²", median over rooms),
 * the flat's total ("4 RoK, ca 89 m²"), else a guess that says so.
 *
 * Pure: no DOM, no Node APIs.
 */
import { seedRooms, type RoomSeed, type SeededPlan } from './seeds.ts';
import type { RasterImage } from './lines.ts';
import { polygonArea, type Point } from '../vectorPlan/rooms.ts';
import { isFixtureCode } from '../vectorPlan/fixtures.ts';
import { isSecondaryAreaName, roomTypeFromName } from '../../components/floormap/utils/roomType.ts';

/** A piece of text on the picture, centre in pixels. */
export interface PictureText {
  text: string;
  x: number;
  y: number;
}

export interface PictureSeed extends RoomSeed {
  /** "ca 11 m²" written with the name, when there is one. */
  writtenM2?: number;
}

const NUMBERED_ROOM = /^\s*(rum|room|zimmer|pièce|habitación)\s*\d+\s*$/iu;
/** "11 m²", "ca 11,5 m2", "89 kvm". */
// No \b after "²": it is not a word character, so a word boundary never follows it.
const AREA = /(?:ca\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:m²|m2|kvm)(?![\p{L}\d])/iu;

const toNumber = (s: string) => Number(s.replace(',', '.'));

/** One side of a written room size: 3,2 · 3.2m · 3200 · 10' · 10'6" · 10'7½". */
const SIDE = String.raw`(\d+(?:[.,]\d+)?)\s*(mm|m|'|’|ft)?\s*(?:(\d+)\s*(½)?\s*(?:"|”|''|in))?`;
/** "10'x12'", "3,2 x 4,1 m", "8m × 6m", "3200x4100": a room's two sides as written with its name. */
const SIZE = new RegExp(`${SIDE}\\s*[x×*]\\s*${SIDE}(?:\\s*(mm|m)(?![\\p{L}\\d]))?`, 'iu');

/** A written side in metres: feet when it says so, millimetres when it is a big number, else metres. */
function sideMetres(value: string, unit: string | undefined, inches: string | undefined, half: string | undefined, after: string | undefined): number {
  const v = toNumber(value);
  const u = (unit ?? after ?? '').toLowerCase();
  if (u === "'" || u === '’' || u === 'ft' || inches) return (v * 12 + (inches ? Number(inches) : 0) + (half ? 0.5 : 0)) * 0.0254;
  if (u === 'mm' || (!u && v >= 100)) return v / 1000;
  return v;
}

/** The area of a size written as two sides, m², or undefined when there is none or it is no room's. */
export function sizeM2(text: string): { m2: number; index: number } | undefined {
  const m = text.match(SIZE);
  if (!m || m.index === undefined) return undefined;
  const after = m[9];
  // Feet on one side are feet on both ("10'x12" written without the second mark).
  const feet = [m[2], m[6]].some((u) => u === "'" || u === '’' || u === 'ft');
  const a = sideMetres(m[1], m[2] ?? (feet ? "'" : undefined), m[3], m[4], after);
  const b = sideMetres(m[5], m[6] ?? (feet ? "'" : undefined), m[7], m[8], after);
  const m2 = a * b;
  return m2 >= 0.5 && m2 <= 400 && a <= 40 && b <= 40 ? { m2: Math.round(m2 * 10) / 10, index: m.index } : undefined;
}

/**
 * "Sovrum 13,1": a decimal number after the name is its area with the unit left off (the m² is
 * often its own text run, or a reader drops it). A whole number is not ("Rum 3", "Sovrum 2").
 */
const BARE_AREA = /\s(\d{1,3}[.,]\d{1,2})\s*$/u;

/** Split "Sovrum 1 ca 11 m²" (or "Bed Room 10'x12'", "Sovrum 13,1") into the name and the written area. */
export function splitLabel(text: string): { name: string; m2?: number } {
  const m = text.match(AREA);
  const size = sizeM2(text);
  const at = m && m.index !== undefined ? m.index : size?.index;
  if (at === undefined) {
    const bare = text.match(BARE_AREA);
    const v = bare ? toNumber(bare[1]) : 0;
    if (bare && bare.index !== undefined && bare.index > 0 && v >= 1 && v <= 200) return { name: text.slice(0, bare.index).trim(), m2: v };
    return { name: text.trim() };
  }
  const name = text.slice(0, at).replace(/[\s,–-]+$/u, '').trim();
  return { name, m2: m && m.index !== undefined ? toNumber(m[1]) : size!.m2 };
}

/** A room name is short: a sentence that happens to say "kök" ("plats för kök, wc/dusch …") or a heading is not one. */
const isShort = (name: string) => name.length <= 28 && name.split(/\s+/).length <= 4;

export const isRoomName = (name: string) => !!name && isShort(name) && (NUMBERED_ROOM.test(name) || roomTypeFromName(name) !== null);

const medianOf = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** A label the vision model listed as a room: anything with a letter in it, up to a long one ("Kök & vardagsrum + Entré"). */
const isListedName = (name: string) => !!name && name.length <= 40 && name.split(/\s+/).length <= 6 && /\p{L}/u.test(name) && !isFixtureCode(name);

/** "Bad/" over "Tvätt", "SOVRUM/" over "ARB.RUM": a name broken after its slash is one name. */
function joinBrokenNames(texts: PictureText[], diag: number): PictureText[] {
  const used = new Set<PictureText>();
  const out: PictureText[] = [];
  for (const t of texts) {
    if (used.has(t)) continue;
    if (/\/\s*$/.test(t.text)) {
      const next = texts
        .filter((u) => u !== t && !used.has(u) && u.y > t.y && u.y - t.y < diag * 0.03 && Math.abs(u.x - t.x) < diag * 0.05)
        .sort((a, b) => a.y - b.y)[0];
      if (next) {
        used.add(next);
        out.push({ text: `${t.text.trim()}${next.text.trim()}`, x: (t.x + next.x) / 2, y: (t.y + next.y) / 2 });
        continue;
      }
    }
    out.push(t);
  }
  return out;
}

/**
 * The room names among the picture's texts, one seed each, kept to the plan's
 * own cluster: names whose nearest other name is far away (a title block, a
 * legend entry that happens to say "Kök") are dropped. A text written as a
 * bare area right under a name ("Bad" over "ca 5 m²") lends its m² to it.
 */
export function seedsFromTexts(
  texts: PictureText[],
  imageWidth: number,
  imageHeight: number,
  opts: { listed?: boolean } = {},
): PictureSeed[] {
  const diag = Math.hypot(imageWidth, imageHeight);
  const parts = joinBrokenNames(texts, diag).map((t) => ({ ...t, ...splitLabel(t.text) }));
  // `listed`: the vision model was asked for the rooms only, so every label it gives is one,
  // in whatever words the sketch uses ("Den", "Bedrm 2", "Formal dining", "Sit out"). The
  // word list is for a PDF's text layer, where the room names hide among every other text.
  const named = parts.filter((p) => (opts.listed ? isListedName(p.name) : isRoomName(p.name)));
  const seeds: PictureSeed[] = named.map((p) => {
    let m2 = p.m2;
    if (m2 === undefined) {
      const below = parts.find((q) => !q.name && q.m2 !== undefined && Math.abs(q.x - p.x) < diag * 0.03 && q.y > p.y && q.y - p.y < diag * 0.03);
      m2 = below?.m2;
    }
    return { name: p.name, x: p.x, y: p.y, ...(m2 !== undefined ? { writtenM2: m2 } : {}) };
  });
  if (seeds.length < 3) return seeds;
  // Single-linkage clusters at a fifth of the sheet, or further when the names themselves sit
  // far apart (a small house drawn large: six names, each its room's width from the next).
  const nearest = seeds.map((a) => Math.min(...seeds.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  const reach = Math.max(diag * 0.2, 2.5 * medianOf(nearest));
  const cluster = seeds.map((_, i) => i);
  const root = (i: number): number => (cluster[i] === i ? i : (cluster[i] = root(cluster[i])));
  for (let i = 0; i < seeds.length; i++)
    for (let j = i + 1; j < seeds.length; j++)
      if (Math.hypot(seeds[i].x - seeds[j].x, seeds[i].y - seeds[j].y) < reach) cluster[root(i)] = root(j);
  const sizes = new Map<number, number>();
  seeds.forEach((_, i) => sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1));
  const biggest = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return seeds.filter((_, i) => root(i) === biggest);
}

/** The flat's total written on the sheet or in the file name: the largest area not tied to one room. */
export function totalM2FromTexts(texts: string[]): number | null {
  // Only an area written as one ("89 m²"): two sides ("Garage 8m × 6m") are always one room's.
  const totals = texts
    .filter((t) => AREA.test(t) && !isRoomName(splitLabel(t).name))
    .map((t) => splitLabel(t).m2)
    .filter((v): v is number => v !== undefined && v >= 15 && v <= 400);
  return totals.length ? Math.max(...totals) : null;
}

export type ScaleSource = 'written' | 'roomAreas' | 'totalArea' | 'guess';

export interface PictureScale {
  mmPerPx: number;
  source: ScaleSource;
}

/** A sketch has no scale; this is the width the sheet is assumed to show when nothing says otherwise. */
export const GUESSED_SHEET_WIDTH_MM = 15000;
/** The smallest closed area that is a room of its own, m² (BACKLOG picture-import-walls-only-where-drawn a). */
const MIN_UNNAMED_M2 = 1;
/** No single room in a home is larger than this, unless the flat's written total says so. */
const MAX_ROOM_M2 = 120;



/**
 * mm per pixel, best source first. `writtenMmPerPx` comes from a PDF page's
 * "1:100" (the caller knows the render resolution); a screenshot has none,
 * since the paper size is gone.
 */
export function pictureScale(
  plan: SeededPlan,
  seeds: PictureSeed[],
  opts: { writtenMmPerPx?: number | null; totalM2?: number | null } = {},
): PictureScale {
  if (opts.writtenMmPerPx) return { mmPerPx: opts.writtenMmPerPx, source: 'written' };
  const perRoom: number[] = [];
  for (const room of plan.rooms) {
    if (room.unnamed) continue;
    const seed = room.seed !== undefined ? seeds[room.seed] : undefined;
    if (!seed?.writtenM2 || room.areaPx <= 0) continue;
    perRoom.push(Math.sqrt((seed.writtenM2 * 1e6) / room.areaPx));
  }
  if (perRoom.length >= 2) return { mmPerPx: medianOf(perRoom), source: 'roomAreas' };
  // The written or given total is the home's boarea: the balcony and the garage are not in it.
  const indoorPx = plan.rooms.filter((r) => roomTypeFromName(r.name) !== 'balcony' && !isSecondaryAreaName(r.name)).reduce((s, r) => s + r.areaPx, 0);
  if (opts.totalM2 && indoorPx > 0) return { mmPerPx: Math.sqrt((opts.totalM2 * 1e6) / indoorPx), source: 'totalArea' };
  // One room with its size written (a sketch's "Garage 8m × 6m") still beats any guess.
  if (perRoom.length === 1) return { mmPerPx: perRoom[0], source: 'roomAreas' };
  return { mmPerPx: typicalMmPerPx(plan) ?? GUESSED_SHEET_WIDTH_MM / plan.width, source: 'guess' };
}

/**
 * What a room of each kind usually measures in a home, m². A sketch with no size on it is
 * scaled so its named rooms come out typical: a bedroom about 11 m², not 4 or 40. Still a
 * guess (the caller says so), but one the eye accepts until the user sets the scale.
 */
const TYPICAL_M2: Partial<Record<NonNullable<ReturnType<typeof roomTypeFromName>>, number>> = {
  bedroom: 11,
  living: 22,
  kitchen: 11,
  bathroom: 5,
  wc: 2,
  laundry: 5,
  hall: 6,
};

/**
 * Small rooms the kinds above do not size (beslut C, nattkö 20 okt): a sauna that grows to 28 m² ran out
 * of the house (ho04). Only for the oversize test, never for the scale guess.
 */
const SMALL_ROOM_M2: [RegExp, number][] = [
  [/^(bastu|sauna)$/iu, 4],
  [/^(dusch|duschrum|shower)$/iu, 3],
  // Not kpr: a kapprum is the entrance, open to the hall (Peab 50 kvm lost its name to the cut, 20 okt).
  [/^(klk|klädkammare|garderob|walk-in)$/iu, 3],
  [/^(förråd|frd|förr|städ|städskåp)$/iu, 4],
  [/^(pannrum|panna|tork|torkrum)$/iu, 6],
];

/** Half the widest door, mm: a neck narrower than a door is where a room ends and a hall begins. */
const HALF_DOOR_MM = 500;
/** A piece cut off a grown room is a hall from this size, m²; smaller stays with the room. */
const MIN_HALL_M2 = 2;
/** A room with no known kind is oversize past this, m² (a home's largest rooms are ~35 m²). */
const MAX_UNTYPED_M2 = 35;

/**
 * Seeds whose rooms grew far past their kind: over three times the typical size (a laundry of
 * 60 m²), or past MAX_UNTYPED_M2 for a name with no kind. Balconies are left alone (outdoors
 * has no doors to stop at).
 */
export function oversizeSeeds(plan: Pick<SeededPlan, 'rooms'>, mmPerPx: number): { seed: number; minKeepPx: number }[] {
  const out: { seed: number; minKeepPx: number }[] = [];
  for (const r of plan.rooms) {
    if (r.unnamed || r.seed === undefined) continue;
    const parts = typicalParts(r.name);
    if (parts === 'outdoor') continue;
    const m2 = (r.areaPx * mmPerPx * mmPerPx) / 1e6;
    const limit = parts ? 3 * parts : MAX_UNTYPED_M2;
    // What the name keeps after the cut is at least a third of a typical room of its kind.
    if (m2 > limit) out.push({ seed: r.seed, minKeepPx: ((parts ?? MAX_UNTYPED_M2 / 3) * 0.3 * 1e6) / (mmPerPx * mmPerPx) });
  }
  return out;
}

/**
 * The typical size of a named room, m²: a combined name is its parts together ("Vardagsrum/Kök"
 * 22 + 11, "Kök & vardagsrum"), 'outdoor' for a balcony, null when no part has a kind.
 */
export function typicalParts(name: string): number | 'outdoor' | null {
  if (roomTypeFromName(name) === 'balcony') return 'outdoor';
  let sum = 0;
  for (const part of name.split(/\s*(?:\/|&|\+|,|\soch\s|\sand\s)\s*/iu)) {
    const type = roomTypeFromName(part);
    const word = part.trim().replace(/\.$/u, '');
    const typical = SMALL_ROOM_M2.find(([re]) => re.test(word))?.[1] ?? (type ? TYPICAL_M2[type] : undefined);
    if (typical) sum += typical;
  }
  return sum || null;
}

/**
 * mm per pixel that makes the named rooms typical for their kinds TOGETHER (sum against sum: a
 * seed caught in a pocket grows a 1 m² "living room" that a per-room median would follow);
 * null under two such rooms.
 */
export function typicalMmPerPx(plan: Pick<SeededPlan, 'rooms'>): number | null {
  let m2 = 0, px = 0, n = 0;
  for (const r of plan.rooms) {
    if (r.unnamed || r.areaPx <= 0) continue;
    const type = roomTypeFromName(r.name);
    const typical = type ? TYPICAL_M2[type] : undefined;
    if (!typical) continue;
    m2 += typical;
    px += r.areaPx;
    n++;
  }
  return n >= 2 ? Math.sqrt((m2 * 1e6) / px) : null;
}

export interface PicturePlan {
  plan: SeededPlan;
  seeds: PictureSeed[];
  scale: PictureScale;
  /** Rooms in mm, with the name the seed gave; unnamed ones far from every seed are dropped. */
  /** `alsoNamed`: names merged into the room (one open floor), where they are written, mm. */
  rooms: { name: string; unnamed: boolean; points: Point[]; m2: number; writtenM2?: number; alsoNamed?: { name: string; x: number; y: number }[] }[];
}

/**
 * Read a picture as a plan. `seeds` from `seedsFromTexts` (PDF text layer) or
 * from the vision model; with none, the caller gets back an empty plan and
 * decides on the shell rung.
 */
export function readPicturePlan(
  img: RasterImage,
  seeds: PictureSeed[],
  opts: { writtenMmPerPx?: number | null; totalM2?: number | null; sheetRules?: { confine?: boolean; escape?: boolean; union?: number }; noSplit?: boolean; windows?: boolean; thinPen?: boolean } = {},
): PicturePlan {
  // A closed area of a square metre is a room (a store room, a WC): with the scale written on the
  // sheet that is known before anything grows; otherwise the growth's own share of the sheet.
  const minRoomShare = opts.writtenMmPerPx ? MIN_UNNAMED_M2 * 1e6 / (opts.writtenMmPerPx ** 2) / (img.width * img.height) : undefined;
  let plan = seedRooms(img, seeds, { sheet: true, sheetRules: opts.sheetRules, minRoomShare, windows: opts.windows, thinPen: opts.thinPen });
  let scale = pictureScale(plan, seeds, opts);
  // A room grown far past its kind's size ran out through its door into a hall nobody named:
  // grown again, cut at the first door-wide neck from its name.
  const oversize = oversizeSeeds(plan, scale.mmPerPx);
  if (oversize.length && !opts.noSplit) {
    const k0 = scale.mmPerPx;
    plan = seedRooms(img, seeds, {
      sheet: true,
      sheetRules: opts.sheetRules,
      minRoomShare,
      windows: opts.windows,
      thinPen: opts.thinPen,
      split: { seeds: oversize, neckPx: HALF_DOOR_MM / k0, minPiecePx: (MIN_HALL_M2 * 1e6) / (k0 * k0) },
    });
    scale = pictureScale(plan, seeds, opts);
  }
  // An unnamed closed area belongs to the plan only if it lies within the named rooms' outline
  // (a cupboard, an unlabelled hall, the entrance's kapprum beside the WC); a box in the title
  // block or the logo does not. The outline is the box around the grown named rooms, not
  // around their names: a hall in the plan's corner lies beyond every name.
  const namedPts = plan.rooms.filter((r) => !r.unnamed).flatMap((r) => r.points);
  const fromRooms = namedPts.length > 0;
  const xs = fromRooms ? namedPts.map((p) => p.x) : seeds.map((s) => s.x);
  const ys = fromRooms ? namedPts.map((p) => p.y) : seeds.map((s) => s.y);
  const pad = Math.max(plan.width, plan.height) * (fromRooms ? 0.02 : 0.08);
  const box = xs.length
    ? { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad }
    : null;
  const within = (pts: Point[]) => {
    if (!box) return false;
    return pts.every((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1);
  };
  const k = scale.mmPerPx;
  // A room bigger than the whole flat ran out through an open side (a balcony
  // open to the yard): dropped, not reported as 300 m² of balcony.
  const leakPx = (Math.max(MAX_ROOM_M2, (opts.totalM2 ?? 0) * 1.2) * 1e6) / (k * k);
  const rooms = plan.rooms
    .filter((r) => !r.unnamed || within(r.points))
    .filter((r) => scale.source === 'guess' || r.areaPx <= leakPx)
    .map((r) => {
      const points = r.points.map((p) => ({ x: p.x * k, y: p.y * k }));
      const writtenM2 = r.seed !== undefined ? seeds[r.seed]?.writtenM2 : undefined;
      const alsoNamed = r.alsoNamed?.map((a) => ({ name: a.name, x: a.x * k, y: a.y * k }));
      return { name: r.name, unnamed: r.unnamed, points, m2: polygonArea(points) / 1e6, ...(writtenM2 !== undefined ? { writtenM2 } : {}), ...(alsoNamed ? { alsoNamed } : {}) };
    });
  return { plan, seeds, scale, rooms };
}
