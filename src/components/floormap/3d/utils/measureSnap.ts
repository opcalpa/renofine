/**
 * Mät (T) in 3D (beslut linjalen 10 dec, steg 2): the points a measure holds to, the same kinds as the plan's Mät
 * (ends, middles, corners), taken from the things' boxes and the walls' faces. Cmd measures freely; Shift keeps the
 * measure along one direction (across, along or up), as the plan's Shift keeps it square.
 * Pure. Scene space in mm: x, y up, z = plan y; the scene's walls are in mm.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import type { SceneObject } from './sceneObjects';
import { boxCorners, type P3, type ScreenPoint } from './boxSelect';

/** How near on the screen a point holds the pointer, px. */
export const MEASURE_SNAP_PX = 12;

const mid = (a: P3, b: P3): P3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

/** A box's corners and the middle of each edge. */
function boxPoints(o: SceneObject): P3[] {
  const c = boxCorners(o);
  // boxCorners gives (bottom, top) per footprint corner, in the order (-,-) (-,+) (+,-) (+,+).
  const foot = [0, 2, 6, 4];
  const edges: [P3, P3][] = [];
  for (let i = 0; i < 4; i++) {
    const a = foot[i], b = foot[(i + 1) % 4];
    edges.push([c[a], c[b]], [c[a + 1], c[b + 1]], [c[a], c[a + 1]]);
  }
  return [...c, ...edges.map(([a, b]) => mid(a, b))];
}

/** Both faces of a wall: each face's ends and middle, at the floor and at the top. */
function wallPoints(w: FloorMapShape): P3[] {
  const c = w.coordinates as LineCoordinates | undefined;
  if (w.type !== 'wall' || typeof c?.x1 !== 'number') return [];
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (len < 1) return [];
  const half = (w.thicknessMM ?? 0) / 2;
  const nx = -(c.y2 - c.y1) / len, nz = (c.x2 - c.x1) / len;
  const top = w.heightMM || 2400;
  const out: P3[] = [];
  for (const s of [-1, 1]) {
    const a = { x: c.x1 + nx * half * s, z: c.y1 + nz * half * s };
    const b = { x: c.x2 + nx * half * s, z: c.y2 + nz * half * s };
    const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    for (const y of [0, top]) out.push({ ...a, y }, { ...b, y }, { ...m, y });
  }
  return out;
}

/** Every point a measure may hold to. */
export function measurePoints(objects: SceneObject[], walls: FloorMapShape[]): P3[] {
  return [...objects.flatMap(boxPoints), ...walls.flatMap(wallPoints)];
}

/** The point nearest the pointer on the screen, within reach, that the eye sees (`seen`: not hidden behind a thing). */
export function nearestPoint(
  points: P3[],
  pointer: { x: number; y: number },
  project: (p: P3) => ScreenPoint,
  seen: (p: P3) => boolean = () => true,
  reachPx = MEASURE_SNAP_PX,
): P3 | null {
  const near = points
    .map((p) => ({ p, s: project(p) }))
    .filter(({ s }) => !s.behind)
    .map(({ p, s }) => ({ p, d: Math.hypot(s.x - pointer.x, s.y - pointer.y) }))
    .filter(({ d }) => d <= reachPx)
    .sort((a, b) => a.d - b.d);
  return near.find(({ p }) => seen(p))?.p ?? null;
}

/** Shift: the end keeps only the largest of its three steps from the start, so the measure runs one way. */
export function alongOneWay(from: P3, to: P3): P3 {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const k = (['x', 'y', 'z'] as const).reduce((a, b) => (Math.abs(d[b]) > Math.abs(d[a]) ? b : a));
  return { x: from.x, y: from.y, z: from.z, [k]: to[k] };
}

export const distanceMM = (a: P3, b: P3) => Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
