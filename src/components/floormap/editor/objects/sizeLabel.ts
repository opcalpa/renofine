/**
 * Where a custom object writes its size in the plan (ObjectsLayer): the line just under its name, which stands on
 * the object's middle. A double-click on that line types the measures (ObjectSizeFields); anywhere else on the
 * object it opens the details, as everywhere.
 */
import type { FloorMapShape } from '../../types';
import { objectFootprintWorld, objectPlacement } from './objectModel';

export function onSizeLabel(shape: FloorMapShape, world: { x: number; y: number }, zoom: number): boolean {
  const fp = objectFootprintWorld(shape);
  if (!fp) return false;
  const { center, rotation } = objectPlacement(shape);
  const rad = (-rotation * Math.PI) / 180;
  const dx = world.x - center.x;
  const dy = world.y - center.y;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  let ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  // Turned past a quarter, the text is turned back half a turn: its second line is above the middle.
  const turn = ((rotation % 360) + 360) % 360;
  if (turn > 90 && turn <= 270) ly = -ly;
  // ObjectsLayer centres the name line on the middle; the size line is the next one down.
  const font = Math.min(11 / zoom, fp.w / 6);
  const top = font * 0.6;
  return Math.abs(lx) <= fp.w / 2 && ly >= top && ly <= top + font * 1.2 + 2 / zoom;
}
