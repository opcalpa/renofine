/**
 * Light under a wall cabinet (Carl 2026-12-07, Furusundsgatan: spots hidden
 * under the wall cabinets, over the worktop): the light belongs to the
 * cabinet, so it is a choice on the cabinet, not a fitting of its own. It is
 * drawn as a lit strip under the cabinet in the wall view and in 3D, and
 * Mängder counts it in running metres along the cabinets that have it.
 */

import type { FloorMapShape } from '../../types';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { getObjectDef, objectElevationMM } from './objectModel';

/** A cabinet that hangs on the wall above the worktop: the only kind that has light under it. */
export function hasUnderLightChoice(shape: FloorMapShape): boolean {
  return getObjectDef(shape)?.grammar?.kind === 'cabinet' && (objectElevationMM(shape) ?? 0) >= OBJECT_STYLE.overheadFromMM;
}

/** The cabinet has light under it. */
export function hasUnderLight(shape: FloorMapShape): boolean {
  return shape.metadata?.underLight === true && hasUnderLightChoice(shape);
}
