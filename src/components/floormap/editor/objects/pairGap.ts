/**
 * The free gap between two selected things (Carl 10 dec: "hur kan jag snabbt mäta avståndet mellan hyllplanen? ... mått
 * också ska visas mer automatiskt när jag markerar flera objekt"). Face to face, never centre to centre: two shelves give
 * the opening between them, two cabinets the gap between their sides. Only when they face each other straight on one
 * axis (overlapping on the other two); two things standing diagonally have no single free gap, and none is shown.
 *
 * Typing a new figure moves the second one (the one picked last), the way the details panel moves a thing to a typed
 * gap: exact, along the axis, and a thing on a wall stays on its wall. Plan x/y in world units in, mm out; height in mm.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { clearBoxOf, type ClearBox } from './objectClearance';
import { objectPlacement, worldFromWallRelative } from './objectModel';
import type { GapMove } from './objectGaps';

export type PairAxis = 'x' | 'y' | 'z';

export interface PairGap {
  axis: PairAxis;
  /** The free gap, mm. */
  mm: number;
  /** The line between the two faces, mm (x, y on the plan; z above the floor). */
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  /** +1 when the second thing lies on the + side of the first along the axis. */
  sign: 1 | -1;
}

interface MmBox {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

const TOUCH_MM = 0.5;

function mmBox(b: ClearBox): MmBox {
  const k = worldPerMm();
  return { x: [b.minX / k, b.maxX / k], y: [b.minY / k, b.maxY / k], z: [b.bottom, b.top] };
}

/** Positive when apart, with which side the second lies on. */
function apart(a: [number, number], b: [number, number]): { gap: number; sign: 1 | -1 } {
  const after = b[0] - a[1];
  const before = a[0] - b[1];
  return after >= before ? { gap: after, sign: 1 } : { gap: before, sign: -1 };
}

const mid = (a: [number, number], b: [number, number]) => (Math.max(a[0], b[0]) + Math.min(a[1], b[1])) / 2;

export function pairGapOfBoxes(a: ClearBox, b: ClearBox): PairGap | null {
  const A = mmBox(a);
  const B = mmBox(b);
  const axes: PairAxis[] = ['x', 'y', 'z'];
  const sep = Object.fromEntries(axes.map((k) => [k, apart(A[k], B[k])])) as Record<PairAxis, { gap: number; sign: 1 | -1 }>;
  const facing = axes.filter((k) => sep[k].gap > TOUCH_MM && axes.every((o) => o === k || sep[o].gap < -TOUCH_MM));
  if (facing.length !== 1) return null;
  const axis = facing[0];
  const { gap, sign } = sep[axis];
  const at = { x: mid(A.x, B.x), y: mid(A.y, B.y), z: mid(A.z, B.z) };
  const fromFace = sign === 1 ? A[axis][1] : A[axis][0];
  const toFace = sign === 1 ? B[axis][0] : B[axis][1];
  return { axis, mm: Math.round(gap), sign, from: { ...at, [axis]: fromFace }, to: { ...at, [axis]: toFace } };
}

export function pairGap(a: FloorMapShape, b: FloorMapShape): PairGap | null {
  const ba = clearBoxOf(a);
  const bb = clearBoxOf(b);
  return ba && bb ? pairGapOfBoxes(ba, bb) : null;
}

/** What makes the gap `mm`: the second thing moved along the axis. Null when it cannot move that way. */
export type PairGapMove = { kind: 'plan'; move: GapMove } | { kind: 'height'; bottom: number };

export function moveForPairGap(a: FloorMapShape, b: FloorMapShape, mm: number, shapes: FloorMapShape[]): PairGapMove | null {
  const g = pairGap(a, b);
  if (!g || mm < 0) return null;
  const shift = (mm - g.mm) * g.sign;
  if (g.axis === 'z') {
    const box = clearBoxOf(b);
    return box ? { kind: 'height', bottom: Math.round(Math.max(0, box.bottom + shift)) } : null;
  }
  const { center, rotation } = objectPlacement(b);
  const d = { x: g.axis === 'x' ? shift : 0, y: g.axis === 'y' ? shift : 0 };
  const rel = b.wallRelative;
  if (!rel) {
    const k = worldPerMm();
    return { kind: 'plan', move: { center: { x: center.x + d.x * k, y: center.y + d.y * k }, rotation, wallRelative: null } };
  }
  // On a wall it slides along it; a gap straight out from the wall is not one to type here.
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!wall || typeof c?.x1 !== 'number') return null;
  const ux = c.x2 - c.x1;
  const uy = c.y2 - c.y1;
  const len = Math.hypot(ux, uy);
  if (!len) return null;
  const along = (d.x * ux + d.y * uy) / len;
  if (Math.abs(Math.abs(along) - Math.abs(shift)) > 0.5) return null;
  const next = { ...rel, distanceFromWallStart: rel.distanceFromWallStart + along };
  const placed = worldFromWallRelative(next, wall);
  return placed ? { kind: 'plan', move: { center: placed.center, rotation: placed.rotation, wallRelative: next } } : null;
}
