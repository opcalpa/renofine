/**
 * Which plan shapes stand up as walls in 3D.
 *
 * A wall does, and so does a legacy `line` (the old editor's wall with a
 * thickness). A room boundary does not (a line on the plan, nothing standing),
 * and neither does a sketch line drawn with the shape tool.
 */
import type { FloorMapShape } from '../../types';
import { isBoundary } from '../../utils/wallKind';
import { isSketchLine } from '../../utils/sketchLine';

export function standsAsWall3D(shape: FloorMapShape): boolean {
  if (shape.type !== 'wall' && shape.type !== 'line') return false;
  return !isBoundary(shape) && !isSketchLine(shape);
}
