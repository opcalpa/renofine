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
import { roomTypeFromName } from '../../components/floormap/utils/roomType.ts';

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

/** Split "Sovrum 1 ca 11 m²" into the name and the written area. */
export function splitLabel(text: string): { name: string; m2?: number } {
  const m = text.match(AREA);
  if (!m || m.index === undefined) return { name: text.trim() };
  const name = text.slice(0, m.index).replace(/[\s,–-]+$/u, '').trim();
  return { name, m2: toNumber(m[1]) };
}

/** A room name is short: a sentence that happens to say "kök" ("plats för kök, wc/dusch …") or a heading is not one. */
const isShort = (name: string) => name.length <= 28 && name.split(/\s+/).length <= 4;

export const isRoomName = (name: string) => !!name && isShort(name) && (NUMBERED_ROOM.test(name) || roomTypeFromName(name) !== null);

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
export function seedsFromTexts(texts: PictureText[], imageWidth: number, imageHeight: number): PictureSeed[] {
  const diag = Math.hypot(imageWidth, imageHeight);
  const parts = joinBrokenNames(texts, diag).map((t) => ({ ...t, ...splitLabel(t.text) }));
  const named = parts.filter((p) => isRoomName(p.name));
  const seeds: PictureSeed[] = named.map((p) => {
    let m2 = p.m2;
    if (m2 === undefined) {
      const below = parts.find((q) => !q.name && q.m2 !== undefined && Math.abs(q.x - p.x) < diag * 0.03 && q.y > p.y && q.y - p.y < diag * 0.03);
      m2 = below?.m2;
    }
    return { name: p.name, x: p.x, y: p.y, ...(m2 !== undefined ? { writtenM2: m2 } : {}) };
  });
  if (seeds.length < 3) return seeds;
  // Single-linkage clusters at a fifth of the sheet: a plan's names sit together.
  const reach = diag * 0.2;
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
  const totals = texts
    .filter((t) => !isRoomName(splitLabel(t).name))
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
/** No single room in a home is larger than this, unless the flat's written total says so. */
const MAX_ROOM_M2 = 120;

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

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
    const seed = seeds.find((s) => s.name === room.name && s.writtenM2);
    if (!seed?.writtenM2 || room.areaPx <= 0) continue;
    perRoom.push(Math.sqrt((seed.writtenM2 * 1e6) / room.areaPx));
  }
  if (perRoom.length >= 2) return { mmPerPx: median(perRoom), source: 'roomAreas' };
  const indoorPx = plan.rooms.filter((r) => roomTypeFromName(r.name) !== 'balcony').reduce((s, r) => s + r.areaPx, 0);
  if (opts.totalM2 && indoorPx > 0) return { mmPerPx: Math.sqrt((opts.totalM2 * 1e6) / indoorPx), source: 'totalArea' };
  return { mmPerPx: GUESSED_SHEET_WIDTH_MM / plan.width, source: 'guess' };
}

export interface PicturePlan {
  plan: SeededPlan;
  seeds: PictureSeed[];
  scale: PictureScale;
  /** Rooms in mm, with the name the seed gave; unnamed ones far from every seed are dropped. */
  rooms: { name: string; unnamed: boolean; points: Point[]; m2: number }[];
}

/**
 * Read a picture as a plan. `seeds` from `seedsFromTexts` (PDF text layer) or
 * from the vision model; with none, the caller gets back an empty plan and
 * decides on the shell rung.
 */
export function readPicturePlan(
  img: RasterImage,
  seeds: PictureSeed[],
  opts: { writtenMmPerPx?: number | null; totalM2?: number | null; sheetRules?: { confine?: boolean; escape?: boolean } } = {},
): PicturePlan {
  const plan = seedRooms(img, seeds, { sheet: true, sheetRules: opts.sheetRules });
  const scale = pictureScale(plan, seeds, opts);
  // An unnamed closed area belongs to the plan only if it lies among the named rooms (a
  // cupboard, an unlabelled hall); a box in the title block or the logo does not.
  const xs = seeds.map((s) => s.x), ys = seeds.map((s) => s.y);
  const pad = Math.max(plan.width, plan.height) * 0.08;
  const box = seeds.length
    ? { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad }
    : null;
  const within = (pts: Point[]) => {
    if (!box) return false;
    const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
    return c.x >= box.x0 && c.x <= box.x1 && c.y >= box.y0 && c.y <= box.y1;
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
      return { name: r.name, unnamed: r.unnamed, points, m2: polygonArea(points) / 1e6 };
    });
  return { plan, seeds, scale, rooms };
}
