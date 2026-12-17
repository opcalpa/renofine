/**
 * Several things on one wall moved as one (Carl 17 dec: "kunde inte auto snappa runt hyllorna inkl böcker mot önskad
 * vägg och dess 90 gradiga annorlunda vinkel"): the one the hand holds goes by the placement rule, and when it goes onto
 * another wall the rest follow it there, turned with it, each where it stood beside it and at its own height, the way
 * one thing goes onto another wall. Also a paste onto a wall (pasteOnWall.ts). Pure.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { worldFromWallRelative } from './objectModel';
import { objectSize } from './objectSize';

type Point = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;

export interface Placed {
  center: Point;
  /** Degrees. */
  rotation: number;
  wallRelative: WallRel | null;
}

export interface Followed extends Placed {
  id: string;
}

/** Its side of its wall line: +1 on the wall's left (perpendicular offsets up), else -1. Its back is on the face. */
const sideOf = (rel: WallRel) => (rel.perpendicularOffset >= 0 ? 1 : -1);

/** Has the lead gone onto another wall (or off its wall), so the rest must follow it rather than slide along theirs? */
export const leftItsWall = (from: Placed, to: Placed): boolean => !!from.wallRelative?.wallId && to.wallRelative?.wallId !== from.wallRelative.wallId;

/**
 * Where `member` goes when the lead went from `from` to `to`: turned about the lead by the lead's turn, onto the lead's
 * new wall when it stood on the lead's old one (its height and distance out from the wall kept), else free.
 */
export function followLead(member: { id: string; width?: number } & Placed, from: Placed, to: Placed, shapes: FloorMapShape[]): Followed {
  const turn = ((to.rotation - from.rotation) * Math.PI) / 180;
  const v = { x: member.center.x - from.center.x, y: member.center.y - from.center.y };
  const center = {
    x: to.center.x + v.x * Math.cos(turn) - v.y * Math.sin(turn),
    y: to.center.y + v.x * Math.sin(turn) + v.y * Math.cos(turn),
  };
  const rotation = member.rotation + (to.rotation - from.rotation);
  const was = member.wallRelative;
  const lead0 = from.wallRelative;
  const lead1 = to.wallRelative;
  const wall = lead1 ? shapes.find((s) => s.id === lead1.wallId && s.type === 'wall') : undefined;
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (!was?.wallId || !lead0 || was.wallId !== lead0.wallId || !lead1 || !wall || typeof c?.x1 !== 'number' || typeof c.y1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y2 !== 'number') {
    return { id: member.id, center, rotation, wallRelative: null };
  }
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!len) return { id: member.id, center, rotation, wallRelative: null };
  const ppm = worldPerMm();
  const along = ((center.x - c.x1) * (c.x2 - c.x1) + (center.y - c.y1) * (c.y2 - c.y1)) / len / ppm;
  const out = (was.perpendicularOffset - lead0.perpendicularOffset) * sideOf(lead0) * sideOf(lead1);
  const width = member.width ?? objectSize(shapes.find((s) => s.id === member.id))?.width ?? 0;
  const rel: WallRel = { ...was, wallId: lead1.wallId, distanceFromWallStart: along - width / 2, perpendicularOffset: lead1.perpendicularOffset + out };
  const placed = worldFromWallRelative(rel, wall);
  return placed ? { id: member.id, center: placed.center, rotation: placed.rotation, wallRelative: rel } : { id: member.id, center, rotation, wallRelative: null };
}

/** Several things that hang on one wall: the lead on it, the rest on it too or on none (a book on its shelf). */
export function isWallUnit(shapes: FloorMapShape[]): boolean {
  const wallId = shapes[0]?.wallRelative?.wallId;
  return shapes.length > 1 && !!wallId && shapes.every((s) => !!s.metadata?.isUnifiedObject && (!s.wallRelative?.wallId || s.wallRelative.wallId === wallId));
}
