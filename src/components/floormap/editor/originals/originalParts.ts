/**
 * The original behind a copy (Carl 16 dec: "kan jag återse vad originalmåtten var på en väggöppning ... utan att köra
 * Ångra i massa steg"). Every part of a copied drawing remembers the part it was copied from (`copiedFrom`, set in
 * sketchCopy.ts), so a wall or an opening in the copy can show its original as a ghost, say what differs, and be put
 * back to the original's measures alone, as one undo step, without touching what else was drawn.
 *
 * The original is the part itself, as it stands now: the drawing the copy was made from is the truth, and a copy is
 * where one tries things. A drawing that is no copy has no original here; Ångra and the plan's versions cover it.
 *
 * A copy stands beside its original or on another plan, so the ghost is the original moved by the copy's offset: the
 * offset most of the copy's joined walls share with their originals, so a wall that was itself moved still shows
 * where it stood. Pure; the shapes of other plans are passed in.
 */
import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { makeUpdatePatch, type Patch } from '../core/patches';
import { openingHeights, openingPlacement, openingWidthMM, projectOntoWall, wallFrame, type Point } from '../geometry/openingGeometry';
import { mmToWorld, worldToMm } from '../core/units';

/** The id of the part this one was copied from, or null. */
export const originalIdOf = (shape: Pick<FloorMapShape, 'metadata'>): string | null => {
  const id = shape.metadata?.copiedFrom;
  return typeof id === 'string' ? id : null;
};

const lineOf = (s: FloorMapShape): LineCoordinates | null =>
  s.type === 'wall' && s.coordinates && 'x1' in (s.coordinates as object) ? (s.coordinates as LineCoordinates) : null;

const TOUCH_MM = 20;

/** Distance from a point to a wall's centre line (world units). */
function toSegment(p: Point, c: LineCoordinates): number {
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / len2)) : 0;
  return Math.hypot(p.x - (c.x1 + t * dx), p.y - (c.y1 + t * dy));
}

/** Two walls touch when an end of one lies on the other: a corner, or a partition standing on a wall (a T). */
function touches(a: LineCoordinates, b: LineCoordinates, tol: number): boolean {
  const ends = (c: LineCoordinates): Point[] => [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }];
  return ends(a).some((p) => toSegment(p, b) <= tol) || ends(b).some((p) => toSegment(p, a) <= tol);
}

/** The walls that touch `wall`, all the way round: one copied drawing, not the one beside it. */
function wallGroup(wall: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  const walls = shapes.flatMap((s) => {
    const c = lineOf(s);
    return c ? [{ s, c }] : [];
  });
  const tol = mmToWorld(TOUCH_MM);
  const group = new Set([wall.id]);
  let edge = walls.filter((w) => w.s.id === wall.id);
  while (edge.length) {
    const next = walls.filter((w) => !group.has(w.s.id) && edge.some((e) => touches(e.c, w.c, tol)));
    for (const w of next) group.add(w.s.id);
    edge = next;
  }
  return walls.filter((w) => group.has(w.s.id)).map((w) => w.s);
}

/**
 * How far the copy stands from its original (world units): the offset most of the joined walls share with their
 * originals, to the millimetre. A drawing copied to another plan stands on the spot (0, 0).
 */
export function copyOffset(wall: FloorMapShape, shapes: FloorMapShape[], originals: Map<string, FloorMapShape>): Point | null {
  const counts = new Map<string, { offset: Point; n: number }>();
  for (const copy of wallGroup(wall, shapes)) {
    const from = copy ? originals.get(originalIdOf(copy) ?? '') : undefined;
    const a = copy && lineOf(copy);
    const b = from && lineOf(from);
    if (!a || !b) continue;
    const offset = { x: a.x1 - b.x1, y: a.y1 - b.y1 };
    const key = `${Math.round(worldToMm(offset.x))},${Math.round(worldToMm(offset.y))}`;
    const seen = counts.get(key);
    if (seen) seen.n += 1;
    else counts.set(key, { offset, n: 1 });
  }
  let best: { offset: Point; n: number } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best?.offset ?? null;
}

export type OriginalChange = 'width' | 'height' | 'sill' | 'kind' | 'place' | 'length' | 'thickness' | 'wallHeight' | 'openings';

export interface OriginalGhost {
  /** The part in the copy. */
  id: string;
  /** 'object' only for an earlier state shown by "Tidigare": its footprint. */
  kind: 'wall' | 'opening' | 'object';
  /** Said instead of the original's measure (an earlier state: "Tidigare 900 × 2 100 mm"). */
  label?: string;
  /** The original's outline where it would stand in the copy (world units). */
  outline: Point[];
  /** For a wall: the original's openings, drawn in its outline, with their heights for 3D. */
  openings: { outline: Point[]; heightMM: number; sillMM: number }[];
  /** The original's measures (mm), for the label and the row. */
  original: { widthMM: number; heightMM: number; sillMM?: number; thicknessMM?: number };
  /** What differs; empty when the part is as in the original. */
  changes: OriginalChange[];
  /** "Som i originalet": the updates that put the part back. */
  updates: Partial<FloorMapShape>;
  /** An opening's place on its wall in the original (0–1): its place when the wall goes back too. */
  originalPosition?: number;
  /** A wall's doors, windows and openings as in the original: changed ones back, missing ones in, new ones out. */
  openingsBack?: { update: { id: string; updates: Partial<FloorMapShape> }[]; add: FloorMapShape[]; remove: string[] };
}

const MM = 1; // a difference under a millimetre is the same measure
const differs = (a: number, b: number) => Math.abs(a - b) >= MM;
const shift = (p: Point, by: Point): Point => ({ x: p.x + by.x, y: p.y + by.y });

function wallOutline(wall: FloorMapShape, by: Point): Point[] | null {
  const f = wallFrame(wall);
  if (!f) return null;
  const { a, b, n, halfThickness: h } = f;
  return [
    { x: a.x + n.x * h, y: a.y + n.y * h },
    { x: b.x + n.x * h, y: b.y + n.y * h },
    { x: b.x - n.x * h, y: b.y - n.y * h },
    { x: a.x - n.x * h, y: a.y - n.y * h },
  ].map((p) => shift(p, by));
}

function openingGhost(copy: FloorMapShape, from: FloorMapShape, shapes: FloorMapShape[], originals: Map<string, FloorMapShape>): OriginalGhost | null {
  const wall = shapes.find((s) => s.id === copy.parentWallId);
  const fromWall = originals.get(from.parentWallId ?? '') ?? shapes.find((s) => s.id === from.parentWallId);
  if (!wall || !fromWall) return null;
  const by = copyOffset(wall, shapes, originals);
  const was = openingPlacement(from, fromWall);
  const now = openingPlacement(copy, wall);
  const frame = wallFrame(wall);
  if (!by || !was || !now || !frame) return null;
  const center = shift(was.center, by);
  const fromH = openingHeights(from);
  const nowH = openingHeights(copy);
  const fromW = openingWidthMM(from);
  const changes: OriginalChange[] = [];
  if (copy.openingKind !== from.openingKind) changes.push('kind');
  if (differs(openingWidthMM(copy), fromW)) changes.push('width');
  if (differs(nowH.heightMM, fromH.heightMM)) changes.push('height');
  if (differs(nowH.sillMM, fromH.sillMM)) changes.push('sill');
  if (differs(worldToMm(Math.hypot(now.center.x - center.x, now.center.y - center.y)), 0)) changes.push('place');
  return {
    id: copy.id,
    kind: 'opening',
    outline: was.rect.map((p) => shift(p, by)),
    openings: [],
    original: { widthMM: fromW, heightMM: fromH.heightMM, sillMM: fromH.sillMM },
    changes,
    updates: openingBack(copy, from, projectOntoWall(center, frame).t),
    originalPosition: from.positionOnWall ?? 0.5,
  };
}

function wallGhost(copy: FloorMapShape, from: FloorMapShape, shapes: FloorMapShape[], originals: Map<string, FloorMapShape>): OriginalGhost | null {
  const by = copyOffset(copy, shapes, originals);
  const a = lineOf(copy);
  const b = lineOf(from);
  const outline = by && wallOutline(from, by);
  if (!by || !a || !b || !outline) return null;
  const pool = [...originals.values(), ...shapes];
  const openings = pool
    .filter((s, i) => s.type === 'opening' && s.parentWallId === from.id && pool.findIndex((o) => o.id === s.id) === i)
    .flatMap((o) => {
      const p = openingPlacement(o, from);
      return p ? [{ outline: p.rect.map((q) => shift(q, by)), ...openingHeights(o) }] : [];
    });
  const len = (c: LineCoordinates) => worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
  const changes: OriginalChange[] = [];
  if (differs(len(a), len(b))) changes.push('length');
  const moved = [
    [a.x1, b.x1 + by.x],
    [a.y1, b.y1 + by.y],
    [a.x2, b.x2 + by.x],
    [a.y2, b.y2 + by.y],
  ].some(([p, q]) => differs(worldToMm(p - q), 0));
  if (moved && !changes.includes('length')) changes.push('place');
  if (differs(copy.thicknessMM ?? 100, from.thicknessMM ?? 100)) changes.push('thickness');
  if (differs(copy.heightMM ?? 0, from.heightMM ?? 0)) changes.push('wallHeight');
  const openingsBack = wallOpeningsBack(copy, from, shapes, originals);
  if (openingsBack.update.length || openingsBack.add.length || openingsBack.remove.length) changes.push('openings');
  return {
    id: copy.id,
    kind: 'wall',
    outline,
    openings,
    original: { widthMM: Math.round(len(b)), heightMM: from.heightMM ?? 0, thicknessMM: from.thicknessMM },
    changes,
    updates: {
      coordinates: { x1: b.x1 + by.x, y1: b.y1 + by.y, x2: b.x2 + by.x, y2: b.y2 + by.y },
      thicknessMM: from.thicknessMM,
      heightMM: from.heightMM,
      wallTop: from.wallTop,
    },
    openingsBack,
  };
}

/**
 * The copy wall's openings set against the original wall's, the wall standing as in the original: a copied opening
 * that differs goes back, one the copy lost comes back, one the copy got is taken away.
 */
function wallOpeningsBack(copy: FloorMapShape, from: FloorMapShape, shapes: FloorMapShape[], originals: Map<string, FloorMapShape>) {
  const own = shapes.filter((s) => s.type === 'opening' && s.parentWallId === copy.id);
  const theirs = [...originals.values()].filter((s) => s.type === 'opening' && s.parentWallId === from.id);
  const theirIds = new Set(theirs.map((o) => o.id));
  const update: { id: string; updates: Partial<FloorMapShape> }[] = [];
  const remove: string[] = [];
  const matched = new Set<string>();
  for (const o of own) {
    const id = originalIdOf(o);
    const was = id && theirIds.has(id) && !matched.has(id) ? originals.get(id)! : null;
    if (!was) {
      remove.push(o.id);
      continue;
    }
    matched.add(was.id);
    const back = openingBack(o, was, was.positionOnWall ?? 0.5);
    const same =
      o.openingKind === was.openingKind &&
      !differs(openingWidthMM(o), openingWidthMM(was)) &&
      !differs(openingHeights(o).heightMM, openingHeights(was).heightMM) &&
      !differs(openingHeights(o).sillMM, openingHeights(was).sillMM) &&
      Math.abs((o.positionOnWall ?? 0.5) - (was.positionOnWall ?? 0.5)) * worldToMm(wallFrame(from)?.length ?? 0) < MM;
    if (!same) update.push({ id: o.id, updates: back });
  }
  const add = theirs
    .filter((o) => !matched.has(o.id))
    .map((o) => ({
      ...structuredClone(o),
      id: uuidv4(),
      parentWallId: copy.id,
      planId: copy.planId,
      metadata: { ...o.metadata, copiedFrom: originalIdOf(o) ?? o.id },
    }));
  return { update, add, remove };
}

/** The updates that give an opening its original's sort and measures, at `position` on its wall. */
function openingBack(copy: FloorMapShape, from: FloorMapShape, position: number): Partial<FloorMapShape> {
  const meta = from.metadata ?? {};
  const metadata: Record<string, unknown> = { ...copy.metadata };
  for (const k of ['widthMM', 'heightMM', 'sillHeightMM', 'toCeiling'] as const) {
    if (meta[k] === undefined) delete metadata[k];
    else metadata[k] = meta[k];
  }
  return { openingKind: from.openingKind, positionOnWall: position, metadata: metadata as FloorMapShape['metadata'] };
}

/**
 * The original of a wall or an opening in a copy, or null when it is no copy or its original is gone. `originals`
 * holds the parts of other plans (a copy on its own plan); the current plan's shapes are looked in first.
 */
export function originalGhost(shape: FloorMapShape, shapes: FloorMapShape[], originals: Map<string, FloorMapShape>): OriginalGhost | null {
  const id = originalIdOf(shape);
  if (!id || (shape.type !== 'wall' && shape.type !== 'opening')) return null;
  const pool = new Map(originals);
  for (const s of shapes) pool.set(s.id, s);
  const from = pool.get(id);
  if (!from || from.type !== shape.type) return null;
  return shape.type === 'wall' ? wallGhost(shape, from, shapes, pool) : openingGhost(shape, from, shapes, pool);
}

/** The original ids a plan's copies point to that are not on the plan: the parts to fetch from the other plans. */
export function missingOriginals(shapes: FloorMapShape[]): string[] {
  const here = new Set(shapes.map((s) => s.id));
  const ids = new Set<string>();
  for (const s of shapes) {
    if (s.type !== 'wall' && s.type !== 'opening') continue;
    const id = originalIdOf(s);
    if (id && !here.has(id)) ids.add(id);
  }
  return [...ids];
}

/**
 * "Som i originalet" on what is selected, as the patches of one undo step: each wall and opening back to its
 * original's measures, and a wall's doors and windows as in the original. An opening that is selected and whose wall
 * goes back too keeps its place on the wall as in the original.
 */
export function originalPatches(ghosts: OriginalGhost[], shapes: FloorMapShape[]): Patch[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const wallsBack = new Set(ghosts.filter((g) => g.kind === 'wall').map((g) => g.id));
  const updates = new Map<string, Partial<FloorMapShape>>();
  const removed = new Set<string>();
  const added: FloorMapShape[] = [];
  for (const g of ghosts) {
    if (g.kind === 'wall') {
      updates.set(g.id, g.updates);
      for (const u of g.openingsBack?.update ?? []) updates.set(u.id, u.updates);
      for (const id of g.openingsBack?.remove ?? []) removed.add(id);
      added.push(...(g.openingsBack?.add ?? []));
    }
  }
  for (const g of ghosts) {
    if (g.kind !== 'opening' || removed.has(g.id)) continue;
    const wallId = byId.get(g.id)?.parentWallId;
    if (wallId && wallsBack.has(wallId)) {
      if (!updates.has(g.id)) updates.set(g.id, { ...g.updates, positionOnWall: g.originalPosition });
    } else updates.set(g.id, g.updates);
  }
  const patches: Patch[] = [];
  for (const [id, u] of updates) {
    const shape = byId.get(id);
    if (shape && !removed.has(id)) patches.push(makeUpdatePatch(shape, u));
  }
  for (const id of removed) {
    const shape = byId.get(id);
    if (shape) patches.push({ op: 'remove', shape });
  }
  for (const shape of added) patches.push({ op: 'add', shape });
  return patches;
}
