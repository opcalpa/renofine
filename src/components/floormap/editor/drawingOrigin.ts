/**
 * Ursprung (BACKLOG twin-drawings-accumulate): which drawing a wall, opening,
 * room or object came from, and how that drawing drew it. A later revision of
 * the same drawing refines its own parts; a part changed by hand since the
 * drawing drew it stands as the user left it (handändrat vinner).
 *
 * Two remembered shapes per wall and opening:
 * - `readAs`: what the drawing says, as read, before the import tidied it.
 *   Rev B is compared with this, so the same sheet read again changes nothing.
 * - `drawnAs`: how the import left it on the plan. Moved more than 5 mm from
 *   this, it was changed by hand.
 *
 * Older imports carry only `importId` / `traceId`: the drawing is read out of
 * those, rev A, nothing remembered. No migration, no mass update.
 */

import type { DrawingOrigin, FloorMapShape, LineCoordinates } from '../types';

/** A wall as a drawing drew it, world units; thickness in mm. */
export interface WallAs {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMM: number;
}

/** An opening as the import left it: where along which wall, how wide, which kind. */
export interface OpeningDrawnAs {
  wallId: string;
  t: number;
  widthMM: number;
  kind: string;
}

/** An opening as the drawing says: its middle in world units. */
export interface OpeningReadAs {
  x: number;
  y: number;
  widthMM: number;
  kind: string;
}

/** Closer than this, mm, a part stands as drawn. */
export const SAME_MM = 5;

export function originOf(s: FloorMapShape): DrawingOrigin | null {
  const m = s.metadata;
  const o = m?.origin;
  if (o && typeof o.drawingId === 'string') return o;
  const id = typeof m?.importId === 'string' ? m.importId : typeof m?.traceId === 'string' ? m.traceId : null;
  if (!id) return null;
  const elevation = id.startsWith('elevation-import') || m?.source === 'vector-pdf-elevation';
  return { drawingId: id, kind: elevation ? 'elevation' : 'plan', rev: 1 };
}

/** "A", "B", … for rev 1, 2, … */
export const revLetter = (rev: number): string => String.fromCharCode(64 + Math.max(1, Math.min(26, Math.round(rev))));

export const wallAsOf = (s: FloorMapShape): WallAs => {
  const c = s.coordinates as LineCoordinates;
  return { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, thicknessMM: s.thicknessMM ?? 0 };
};

const sameWall = (a: WallAs, b: WallAs, tolWorld: number) =>
  Math.abs(a.thicknessMM - b.thicknessMM) <= SAME_MM &&
  Math.hypot(a.x1 - b.x1, a.y1 - b.y1) <= tolWorld &&
  Math.hypot(a.x2 - b.x2, a.y2 - b.y2) <= tolWorld;

/** Moved, stretched or made thicker since the import drew it. Never remembered: not a hand edit of a drawing. */
export function wallHandEdited(s: FloorMapShape, mmPerWorld: number): boolean {
  const was = s.metadata?.drawnAs as WallAs | undefined;
  if (!was || typeof was.x1 !== 'number') return false;
  return !sameWall(was, wallAsOf(s), SAME_MM / mmPerWorld);
}

export const openingDrawnAsOf = (s: FloorMapShape): OpeningDrawnAs => ({
  wallId: s.parentWallId ?? '',
  t: s.positionOnWall ?? 0.5,
  widthMM: Number(s.metadata?.widthMM ?? 0),
  kind: s.openingKind ?? 'door',
});

/** Slid, widened, swapped to another kind or moved to another wall since the import placed it. */
export function openingHandEdited(s: FloorMapShape, wallLengthMM: number): boolean {
  const was = s.metadata?.drawnAs as OpeningDrawnAs | undefined;
  if (!was || typeof was.t !== 'number') return false;
  const now = openingDrawnAsOf(s);
  return (
    was.wallId !== now.wallId ||
    was.kind !== now.kind ||
    Math.abs(was.widthMM - now.widthMM) > SAME_MM ||
    Math.abs(was.t - now.t) * wallLengthMM > SAME_MM
  );
}

/** A plan drawing on the plan: what the "ny version?" question names and a revision replaces. */
export interface DrawingOnPlan {
  drawingId: string;
  kind: DrawingOrigin['kind'];
  /** The latest revision on the plan. */
  rev: number;
  /** The file's name, as the latest revision came in. */
  name: string | null;
  walls: number;
}

/** Every drawing with parts on the plan, the one with most walls first. */
export function drawingsOnPlan(shapes: FloorMapShape[], planId: string | null): DrawingOnPlan[] {
  const by = new Map<string, DrawingOnPlan>();
  for (const s of shapes) {
    if (planId && s.planId && s.planId !== planId) continue;
    const o = originOf(s);
    if (!o) continue;
    let d = by.get(o.drawingId);
    if (!d) {
      d = { drawingId: o.drawingId, kind: o.kind, rev: o.rev, name: null, walls: 0 };
      by.set(o.drawingId, d);
    }
    if (o.rev >= d.rev) {
      d.rev = o.rev;
      if (typeof s.metadata?.importName === 'string') d.name = s.metadata.importName;
    }
    if (!d.name && typeof s.metadata?.importName === 'string') d.name = s.metadata.importName;
    if (s.type === 'wall') d.walls++;
  }
  return [...by.values()].sort((a, b) => b.walls - a.walls);
}

/** The words of a file name that say which drawing it is: revision marks, dates and the extension left out. */
function nameWords(name: string): string[] {
  const words = name
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'rev' || w === 'revision' || w === 'version' || w === 'ver') {
      // "rev B", "version 2": the mark after it goes too.
      if (i + 1 < words.length && /^[a-z]?\d{0,3}$/.test(words[i + 1])) i++;
      continue;
    }
    if (/^(rev|v)[a-z0-9]{1,3}$/.test(w)) continue;
    if (/^\d{6,8}$/.test(w)) continue;
    out.push(w);
  }
  return out;
}

/** Two file names for the same drawing: "Plan rev A.pdf" and "plan-rev-b.pdf", the same name twice. */
export function similarDrawingName(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const wa = nameWords(a), wb = nameWords(b);
  if (!wa.length || !wb.length) return a.toLowerCase() === b.toLowerCase();
  const sa = new Set(wa), sb = new Set(wb);
  const shared = [...sa].filter((w) => sb.has(w)).length;
  return shared / new Set([...sa, ...sb]).size >= 0.6;
}
