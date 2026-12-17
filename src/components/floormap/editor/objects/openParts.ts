/**
 * Something open to put things in is its boards, not one box (Carl 17 dec: books set on a shelf of a bookcase stopped
 * against it, "Stannar mot Bokhylla"): the placement rule stops a thing against them, rests it on them and lets it into
 * the space between. The boards come from the grammar (openFrame), the same that draws the bookcase in 3D.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { getObjectDef, objectGrammarContext, objectPlacement } from './objectModel';
import { objectSize } from './objectSize';
import { furnitureSpecWith, openFrame } from '../../objectLibrary/grammar/furnitureRules';
import { CARRIES_FROM_MM, type ClearBox } from './objectClearance';

/** The boards as boxes on the plan (world units across, mm up); null when the thing is one box, or turned off square. */
export function openPartBoxes(shape: FloorMapShape): ClearBox[] | null {
  const spec = getObjectDef(shape)?.grammar;
  const size = objectSize(shape);
  if (!spec || !size?.width || !size.depth || !size.height) return null;
  const { rotation, center } = objectPlacement(shape);
  const quarter = ((Math.round(rotation) % 360) + 360) % 360;
  if (quarter % 90 !== 0) return null;
  const { width: w, depth: d, height: h } = size;
  const solids = openFrame(furnitureSpecWith(spec, objectGrammarContext(shape)), { w, d, h });
  if (!solids) return null;
  const k = worldPerMm();
  const r = (quarter * Math.PI) / 180;
  const cos = Math.round(Math.cos(r));
  const sin = Math.round(Math.sin(r));
  // Local x along the width from its left end, y from its back toward its front (furnitureSolids), turned as the 3D.
  const at = (lx: number, ly: number) => ({ x: center.x + (lx * cos - ly * sin) * k, y: center.y + (lx * sin + ly * cos) * k });
  const bottom = size.bottom ?? 0;
  const carries = h >= CARRIES_FROM_MM;
  return solids.map((b) => {
    const a = at(b.x - w / 2, b.y - d / 2);
    const c = at(b.x + b.w - w / 2, b.y + b.d - d / 2);
    return { minX: Math.min(a.x, c.x), maxX: Math.max(a.x, c.x), minY: Math.min(a.y, c.y), maxY: Math.max(a.y, c.y), bottom: bottom + b.z, top: bottom + b.z + b.h, carries };
  });
}
