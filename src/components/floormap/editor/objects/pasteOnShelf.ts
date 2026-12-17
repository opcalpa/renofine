/**
 * Pasted onto a marked shelf (Carl 17 dec: "om jag har kopierat böcker och markerar en tom hylla och klistrar in så vill
 * jag att dom hamnar ovanpå den markerade hyllan. justera höjden mot objektet, hyllplanet eller det som ligger ovanför
 * så det inte sticker ut över"): small things go onto the shelf, side by side, no higher than the room under what is
 * over them and no wider than the shelf. A bookcase's empty shelf, lowest first. Through the placement rule, as a set-down.
 */
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { mmToWorld, worldPerMm } from '../core/units';
import { useFloorMapStore } from '../../store';
import { CARRIES_FROM_MM, clearBoxOf, overOnPlan, type ClearBox } from './objectClearance';
import { getObjectDef, isUnifiedObjectShape, objectPlacement } from './objectModel';
import { holdsBooks } from './shelfBooks';
import { objectSize, objectSizeUpdates } from './objectSize';
import { openPartBoxes } from './openParts';
import { applySettled, settleMove } from './settleMove';
import { EDGE_SNAP_MM } from './objectSnap';
import { SETS_DOWN_BELOW_MM } from './surfaceUnder';

/** Air under what is over them, and at the shelf's ends, mm. */
const AIR_MM = 20;
const END_MM = 20;
/** Lower than this, a thing pasted onto a shelf is no use there: it keeps its height and the shelf is not chosen. */
const MIN_TALL_MM = 60;
/** A board lies flat: thinner than this. */
const FLAT_MM = 60;

export interface ShelfSpot {
  /** The surface: its box on the plan, its top in mm. */
  surface: ClearBox;
  /** The room over it, mm, to the first thing or board above; Infinity when open to the ceiling. */
  room: number;
}

/** Whether these copies are things to set on a shelf: things, all small. */
export const shelfThings = (clip: FloorMapShape[]): boolean =>
  clip.length > 0 &&
  clip.every((s) => isUnifiedObjectShape(s) && !getObjectDef(s)?.wallBehavior.attachesToWall && (objectSize(s)?.height ?? Infinity) < SETS_DOWN_BELOW_MM);

/**
 * What a paste can go onto: something made to carry things, a bookcase, a built-in bookcase, a wall shelf, a table. Not
 * a row of books (the copy marked after the last paste), not a cabinet (code review 17 dec).
 */
export const carriesPaste = (s: FloorMapShape): boolean => holdsBooks(s) || getObjectDef(s)?.grammar?.kind === 'table';

/** The shelf of `target` a paste goes onto: its empty flat surface, lowest first; null when it carries nothing. */
export function shelfSpot(target: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): ShelfSpot | null {
  const parts = openPartBoxes(target);
  const own = parts ?? [clearBoxOf(target)].filter((b): b is ClearBox => !!b);
  const surfaces = own.filter((b) => b.top >= CARRIES_FROM_MM || b.carries).filter((b) => !parts || b.top - b.bottom <= FLAT_MM);
  if (!surfaces.length) return null;
  const others = shapes.filter((s) => s.id !== target.id && !skip.has(s.id)).flatMap((s) => (openPartBoxes(s) ?? [clearBoxOf(s)]).filter((b): b is ClearBox => !!b));
  const all = [...others, ...own];
  const roomOver = (s: ClearBox) => {
    const over = all.filter((o) => o !== s && o.bottom >= s.top - 1 && overOnPlan(s, o)).map((o) => o.bottom);
    return over.length ? Math.min(...over) - s.top : Infinity;
  };
  const empty = (s: ClearBox) => !others.some((o) => Math.abs(o.bottom - s.top) < 2 && overOnPlan(s, o));
  const usable = surfaces.filter((s) => roomOver(s) >= MIN_TALL_MM + AIR_MM).sort((a, b) => a.top - b.top);
  const pick = usable.find(empty) ?? usable[0];
  return pick ? { surface: pick, room: roomOver(pick) } : null;
}

/** Sets the pasted things (inside the caller's gesture) onto the spot, side by side along the shelf, fitted to it. */
export function setOnShelf(ids: string[], target: FloorMapShape, spot: ShelfSpot): void {
  const { surface, room } = spot;
  const k = worldPerMm();
  const alongX = surface.maxX - surface.minX >= surface.maxY - surface.minY;
  const lengthMM = (alongX ? surface.maxX - surface.minX : surface.maxY - surface.minY) / k - 2 * END_MM;
  const rotation = objectPlacement(target).rotation;
  const shapes0 = useFloorMapStore.getState().shapes;
  const things = ids.map((id) => shapes0.find((s) => s.id === id)).filter((s): s is FloorMapShape => !!s);
  const widths = things.map((s) => objectSize(s)?.width ?? 0);
  const total = widths.reduce((a, b) => a + b, 0);
  const squeeze = total > lengthMM && total > 0 ? lengthMM / total : 1;
  const mid = { x: (surface.minX + surface.maxX) / 2, y: (surface.minY + surface.maxY) / 2 };
  let at = -Math.min(total * squeeze, lengthMM) / 2;
  things.forEach((thing, i) => {
    const w = Math.floor(widths[i] * squeeze);
    const centre = alongX ? { x: mid.x + mmToWorld(at + w / 2), y: mid.y } : { x: mid.x, y: mid.y + mmToWorld(at + w / 2) };
    at += w;
    execute('object.moveTo', { id: thing.id, center: centre, rotation, wallRelative: null });
    const size = objectSize(thing);
    const tall = size?.height && Number.isFinite(room) ? Math.max(MIN_TALL_MM, Math.min(size.height, Math.floor(room - AIR_MM))) : size?.height;
    const now = useFloorMapStore.getState().shapes;
    const moved = now.find((s) => s.id === thing.id);
    const updates = moved ? objectSizeUpdates(moved, { ...(w !== widths[i] ? { width: w } : {}), ...(tall && tall !== size?.height ? { height: tall } : {}) }, now) : null;
    if (updates) execute('shape.update', { id: thing.id, updates });
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const placed = shapes.find((s) => s.id === thing.id);
    if (!placed) return;
    const reach = { capture: mmToWorld(150), release: mmToWorld(150), edge: mmToWorld(EDGE_SNAP_MM), alongMm: EDGE_SNAP_MM };
    const others = new Set(ids.filter((x) => x !== thing.id));
    applySettled(thing.id, settleMove({ shape: placed, target: centre, shapes, planId: currentPlanId, attached: false, free: false, reach, standOn: surface.top, skip: others }));
  });
}

/** The marked thing a paste of these copies goes onto, and where on it; null = paste as before. */
export function pasteShelfFor(clip: FloorMapShape[], shapes: FloorMapShape[], selectedIds: string[]): { target: FloorMapShape; spot: ShelfSpot } | null {
  if (selectedIds.length !== 1 || !shelfThings(clip)) return null;
  const target = shapes.find((s) => s.id === selectedIds[0]);
  if (!target || !isUnifiedObjectShape(target) || !carriesPaste(target) || clip.some((c) => c.id === target.id)) return null;
  // Its own copies, still on the shelf, do not make it full: the paste is more of the same.
  const spot = shelfSpot(target, shapes);
  return spot ? { target, spot } : null;
}

