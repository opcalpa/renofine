/**
 * One height grip for several things (dom 15 dec § 1.1): someone selects the kitchen's wall cabinets by hand and drags
 * one of them up; all of them follow. Each changes by as much as the one dragged, and none past the ceiling over it.
 * Near the ceiling the drag fastens there and saves it as a relation, `metadata.toCeiling`, not a number (as an
 * opening's "Till taket"): the cabinets keep to the ceiling when it changes (buildTopCabinetSyncPatches). A height
 * written or dragged away from the ceiling lets go of it (objectVerticalUpdates).
 *
 * A whole door to the ceiling, not a cabinet with another on top: the hand made the cabinet taller (§ 1.4). A
 * wardrobe with its överskåp keeps its own choice and is left as it is.
 */

import i18n from '@/i18n/config';
import type { FloorMapShape } from '../../types';
import { gripLimits, objectSize, objectSizeUpdates } from './objectSize';
import { ceilingOverMM, topCabinetOf } from './topCabinet';
import { getObjectDef, liesOnFloor } from './objectModel';
import { wearsKitchenFront } from '../../utils/siblings';

/** How close to the ceiling the drag fastens there, mm. */
export const CEILING_SNAP_MM = 40;

export interface HeightsTogether {
  updates: { id: string; updates: Partial<FloorMapShape> }[];
  /** The dragged one's height, mm. */
  heightMM: number;
  /** The drag fastened at the ceiling. */
  toCeiling: boolean;
  /** How many changed, of how many were selected: "5 av 6 ändrade". */
  moved: number;
  of: number;
}

/** Whether something keeps to the ceiling by relation. */
export function keepsToCeiling(shape: FloorMapShape): boolean {
  return shape.metadata?.toCeiling === true && topCabinetOf(shape) === 'none';
}

/**
 * The updates when `anchorId`, one of `ids`, is dragged to `heightMM` (stepped by the caller). `startHeights` are the
 * heights at the press, so a drag that goes up and back down returns everything where it was.
 */
export function heightsTogether(
  shapes: FloorMapShape[],
  ids: string[],
  anchorId: string,
  startHeights: Map<string, number>,
  heightMM: number,
  free: boolean,
): HeightsTogether {
  const anchor = shapes.find((s) => s.id === anchorId);
  const anchorSize = anchor ? objectSize(anchor) : null;
  const anchorStart = startHeights.get(anchorId) ?? anchorSize?.height ?? heightMM;
  const anchorCeiling = anchor ? ceilingOverMM(anchor, shapes) : Infinity;
  const anchorBottom = anchorSize?.bottom ?? 0;
  const height = Math.min(heightMM, Math.max(gripLimits(anchor).min, anchorCeiling - anchorBottom));
  const toCeiling = !free && anchorBottom + height >= anchorCeiling - CEILING_SNAP_MM;
  const delta = height - anchorStart;

  // A wardrobe with its överskåp: the grip sets the wardrobe's own height and the överskåp fills to the ceiling, as
  // before; it is never fastened "Till taket" and never drags others (review 15 dec).
  if (anchor && topCabinetOf(anchor) === 'ceiling') {
    const own = objectSizeUpdates(anchor, { height: Math.max(gripLimits(anchor).min, Math.round(heightMM)) }, shapes);
    return { updates: own ? [{ id: anchorId, updates: own }] : [], heightMM, toCeiling: false, moved: 1, of: ids.length };
  }
  // What follows the drag: the same sort as the one dragged, or any kitchen front with a kitchen front. An outlet, a
  // lamp or a rug in the same box selection keeps its height (review 15 dec).
  const anchorDef = anchor ? getObjectDef(anchor)?.id : undefined;
  const follows = (s: FloorMapShape) =>
    s.id === anchorId || (!liesOnFloor(s) && (getObjectDef(s)?.id === anchorDef || (!!anchor && wearsKitchenFront(anchor) && wearsKitchenFront(s))));

  const updates: HeightsTogether['updates'] = [];
  let moved = 0;
  for (const id of ids) {
    const shape = shapes.find((s) => s.id === id);
    const size = shape ? objectSize(shape) : null;
    if (!shape || !size || size.height == null || shape.locked || topCabinetOf(shape) === 'ceiling' || !follows(shape)) continue;
    const lim = gripLimits(shape);
    const room = ceilingOverMM(shape, shapes) - (size.bottom ?? 0);
    if (room < lim.min) continue;
    const start = startHeights.get(id) ?? size.height;
    const next = Math.round(toCeiling ? room : Math.min(room, Math.max(lim.min, start + delta)));
    const sized = objectSizeUpdates(shape, { height: next }, shapes) ?? {};
    const metadata = { ...shape.metadata, ...sized.metadata };
    if (toCeiling) metadata.toCeiling = true;
    else delete metadata.toCeiling;
    // Counted as following whether or not this move changed it: it stands where the drag puts it (review 15 dec).
    moved++;
    const changed = next !== size.height || !!metadata.toCeiling !== !!shape.metadata?.toCeiling;
    if (changed) updates.push({ id, updates: { ...sized, metadata } });
  }
  return { updates, heightMM: height, toCeiling, moved, of: ids.length };
}

/** What the grip's readout adds: "till taket", "5 av 6 ändrade". Undefined when there is nothing to add. */
export function heightsNote(r: HeightsTogether): string | undefined {
  const parts = [
    r.toCeiling ? i18n.t('floormap.3dGrip.toCeiling', 'till taket') : null,
    r.of > 1 && r.moved < r.of ? i18n.t('floormap.3dGrip.someMoved', '{{moved}} av {{of}} ändrade', { moved: r.moved, of: r.of }) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}
