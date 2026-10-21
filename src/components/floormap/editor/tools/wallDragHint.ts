/**
 * F209 (Cowork varv 3): a wall in a drawn room moves only across itself, and
 * nothing said so; dragged at a slant it seemed to lag the pointer. While it
 * moves, a thin dashed line runs along its normal through where it stood, a
 * measured gap shows how far it has gone, and the readout says it.
 *
 * Chosen over letting it follow the pointer freely: sliding a joined wall
 * along its own line only shears its neighbours and the room stops being a
 * rectangle — the bug c3b775bb fixed. The constraint stays; now it is visible.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import i18n from '@/i18n/config';
import { formatWorldAsMm, mmToWorld } from '../core/units';
import { normalLockedWall } from '../geometry/wallStretch';
import { useEditorUiStore, type Point, type SnapGuideLine } from '../state/uiStore';

/** How far the dashed normal reaches each way from the wall, mm. */
const NORMAL_REACH_MM = 1500;

const mid = (c: LineCoordinates): Point => ({ x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 });

/** Where a joined wall's middle stood when the drag began; null when the drag is free. */
export function wallDragStart(shapes: FloorMapShape[], ids: string[]): Point | null {
  const wall = normalLockedWall(shapes, ids);
  return wall ? mid(wall.coordinates as LineCoordinates) : null;
}

/** Draw the hint for the wall now at `ids[0]`, which started at `from`. */
export function showWallDragHint(shapes: FloorMapShape[], ids: string[], from: Point, pointer: Point): void {
  const wall = shapes.find((s) => s.id === ids[0]);
  const c = wall?.coordinates as LineCoordinates | undefined;
  if (!c || typeof c.x1 !== 'number') return;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return;
  const n = { x: -(c.y2 - c.y1) / L, y: (c.x2 - c.x1) / L };
  const reach = mmToWorld(NORMAL_REACH_MM);
  const now = mid(c);
  const moved = Math.hypot(now.x - from.x, now.y - from.y);
  const guides: SnapGuideLine[] = [
    { from: { x: from.x - n.x * reach, y: from.y - n.y * reach }, to: { x: from.x + n.x * reach, y: from.y + n.y * reach } },
  ];
  if (moved > 0) guides.push({ from, to: now, kind: 'distance', distanceLabel: formatWorldAsMm(moved) });
  const ui = useEditorUiStore.getState();
  ui.setSnapFeedback([], guides);
  ui.setDraft([], pointer, i18n.t('floormap.wallDrag.normalHint', 'Väggen flyttas rakt ut · {{mm}}', { mm: formatWorldAsMm(moved) }));
}
