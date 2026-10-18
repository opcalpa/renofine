/**
 * A sketch line: a stroke drawn with the shape tool (Former), not a wall.
 *
 * The v2 editor stores it as `type: 'line'`, the same type the legacy editor
 * uses for walls with a thickness, so the type alone cannot tell them apart.
 * New strokes carry `metadata.sketch`; older ones are recognised by the
 * sketch stroke the tool has always given them.
 */
import type { FloorMapShape } from '../types';

export const SKETCH_STROKE = '#475569'; // slate-600

export function isSketchLine(shape: Pick<FloorMapShape, 'type' | 'strokeColor' | 'metadata'>): boolean {
  if (shape.type !== 'line') return false;
  return shape.metadata?.sketch === true || shape.strokeColor === SKETCH_STROKE;
}
