/**
 * A sofa's ends, chosen each for itself after it is placed (sofa-ends-and-corner, Carl 16 dec). The back stays where it
 * stood: an end that goes forward makes the sofa deeper toward the room, one taken back makes it shallow again. Vänd (F)
 * swaps the two ends. Pure: updates out, the caller executes them as one step.
 */
import type { FloorMapShape } from '../../types';
import type { SofaEnd, SofaShape } from '../../objectLibrary/grammar/types';
import { reachesForward, SOFA_BODY_MM, sofaFromMeta } from '../../objectLibrary/grammar/sofaRules';
import { getObjectDef, objectPlacement } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';
import { mmToWorld } from '../core/units';

/** A forward end reaches this far in front of the straight part when the sofa was too shallow for it (a divansoffa: 1 600). */
const FORWARD_MM = 700;

/** A sofa with ends to choose: not an armchair, which is one seat. */
export function isEndedSofa(shape: FloorMapShape): boolean {
  const g = getObjectDef(shape)?.grammar;
  return g?.kind === 'sofa' && g.seats !== 1;
}

/** The ends it has: its own, else the card's, else an arm at each end. */
export function sofaEndsOf(shape: FloorMapShape): SofaShape {
  const g = getObjectDef(shape)?.grammar;
  const card = g?.kind === 'sofa' ? g.ends : undefined;
  return sofaFromMeta(shape.metadata?.sofa) ?? card ?? { left: 'arm', right: 'arm' };
}

/** The updates that give the sofa `next` ends, its back where it stands; null when nothing changes. */
export function sofaEndsUpdates(shape: FloorMapShape, next: SofaShape, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  const size = objectSize(shape);
  if (!size?.depth) return null;
  const body = next.bodyMM ?? Math.min(size.depth, SOFA_BODY_MM);
  const wasForward = reachesForward(sofaEndsOf(shape));
  const nowForward = reachesForward(next);
  const depth = nowForward && size.depth < body + 300 ? body + FORWARD_MM : !nowForward && wasForward ? body : size.depth;
  const stored = { ...next, bodyMM: next.bodyMM ?? (nowForward ? body : undefined) };
  const withEnds: FloorMapShape = { ...shape, metadata: { ...shape.metadata, sofa: stored } };
  if (depth === size.depth) return { metadata: withEnds.metadata };
  // The back stays put: the centre moves half the change toward the front (local +y, turned as it stands).
  const { center, rotation } = objectPlacement(shape);
  const rad = (rotation * Math.PI) / 180;
  const half = mmToWorld((depth - size.depth) / 2);
  const moved = { x: center.x - Math.sin(rad) * half, y: center.y + Math.cos(rad) * half };
  const sized = objectSizeUpdates(withEnds, { depth }, shapes, { center: moved });
  return sized ? { ...sized, metadata: { ...withEnds.metadata, ...sized.metadata, sofa: stored } } : { metadata: withEnds.metadata };
}

/** One end changed: `side` gets `end`, the other stays. */
export function withEnd(ends: SofaShape, side: 'left' | 'right', end: SofaEnd): SofaShape {
  return { ...ends, [side]: end };
}

/** Vänd (F): the two ends change sides, each with its width. Null when they are the same. */
export function flippedEnds(shape: FloorMapShape): SofaShape | null {
  if (!isEndedSofa(shape)) return null;
  const e = sofaEndsOf(shape);
  if (e.left === e.right && e.leftMM === e.rightMM) return null;
  return { ...e, left: e.right, right: e.left, leftMM: e.rightMM, rightMM: e.leftMM };
}

/** Vänd (F) as updates, for the plan's and 3D's key alike; null when there is nothing to turn. */
export function flipSofaUpdates(shape: FloorMapShape, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  const flipped = flippedEnds(shape);
  return flipped ? sofaEndsUpdates(shape, flipped, shapes) : null;
}
