/**
 * On the Golv sheet the floor runs on under the cabinets, so they are drawn
 * dashed over it (Jossi's flooring sheet, BACKLOG room-sheet): neither hidden
 * nor toned, so the floor layer reads first and the kitchen is still there.
 * One rule for the planner's canvas and the exported sheet.
 */

import type { FloorMapShape } from '../../types';
import type { Prim } from '../../objectLibrary/grammar/types';
import { getObjectDef } from './objectModel';
import { FIXED_CATEGORIES, planCategory } from '../planLayers';

/** What stands on the floor with the floor laid under it: carcasses, appliances, wardrobes, boxes. */
const UNDER_FLOOR_KINDS: ReadonlySet<string> = new Set(['cabinet', 'appliance', 'wardrobe', 'box', 'shelf']);

export function standsOnFloorSheet(shape: FloorMapShape): boolean {
  const kind = getObjectDef(shape)?.grammar?.kind;
  return !!kind && UNDER_FLOOR_KINDS.has(kind) && FIXED_CATEGORIES.includes(planCategory(shape) ?? '');
}

/** Every line dashed, nothing filled, no material look. */
export const asHiddenPrims = (prims: Prim[]): Prim[] =>
  prims.flatMap((p): Prim[] => {
    if (p.t === 'pattern') return [];
    if (p.t === 'code' || p.t === 'note') return [p];
    return [{ ...p, line: 'hidden', fill: undefined }];
  });
