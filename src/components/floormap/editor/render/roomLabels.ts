/**
 * Each room's name on the plan, worked out once per drawing: the text (name, and the area under
 * it when shown) and the point it is centred on. The room layer letters it there and the wall
 * layer keeps its lengths clear of it, so both read the same placement.
 */
import type { TFunction } from 'i18next';
import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { roomTypeOf } from '../../utils/roomType';
import { roomRules } from '../../utils/roomRules';
import { isPartition } from '../../utils/wallKind';
import { formatSqm } from '@/components/floormap/utils/units';
import { displayRoomName } from '../../utils/roomName';
import { centredInRun, edgesOf, roomLabelAnchor, roomLabelSpan, type LabelSpan } from '../geometry/roomLabel';
import { getObjectDef, objectBounds } from '../objects/objectModel';
import { mmToWorld } from '../core/units';
import { pointInPolygon } from '../geometry/pointInPolygon';

export type RoomLabelPlacement = { anchor: { x: number; y: number }; label: string; outdoor: boolean; span?: LabelSpan };

const onPlan = (s: FloorMapShape, planId: string | null) =>
  !s.hidden && (!planId || s.planId === planId || !s.planId) && s.shapeViewMode !== 'elevation';

export function roomLabelText(shape: FloorMapShape, showAreaLabels: boolean | undefined, t: TFunction): string {
  const outdoor = roomRules(roomTypeOf(shape).type).area === 'outdoor';
  const area = shape.area && showAreaLabels ? `${shape.metadata?.scaleGuessed ? '≈ ' : ''}${formatSqm(shape.area)}` : null;
  const name = shape.name ? displayRoomName(shape.name, t) : '';
  return name ? (area ? `${name}${outdoor ? ' · ' : '\n'}${area}` : name) : '';
}

export function roomLabelPlacements(
  shapes: FloorMapShape[],
  planId: string | null,
  showAreaLabels: boolean | undefined,
  t: TFunction,
): Map<string, RoomLabelPlacement> {
  const partitions = shapes
    .filter((s) => s.type === 'wall' && onPlan(s, planId) && isPartition(s))
    .map((s) => {
      const c = s.coordinates as LineCoordinates;
      return { a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 } };
    });
  // Each wall's two faces: a room's outline can run under a wall, and the name must stay clear of what is drawn over it.
  const wallFaces = shapes
    .filter((s) => s.type === 'wall' && onPlan(s, planId))
    .flatMap((s) => {
      const c = s.coordinates as LineCoordinates;
      const dx = c.x2 - c.x1, dy = c.y2 - c.y1, l = Math.hypot(dx, dy) || 1;
      const h = mmToWorld(s.thicknessMM ?? 100) / 2;
      const n = { x: (-dy / l) * h, y: (dx / l) * h };
      return [-1, 1].map((k) => ({ a: { x: c.x1 + k * n.x, y: c.y1 + k * n.y }, b: { x: c.x2 + k * n.x, y: c.y2 + k * n.y } }));
    });
  // What stands on the floor (a bed, a basin, a sofa): the name finds free floor beside it, never under it (kort
  // room-label-fits-narrow-room: the bedroom's name lay under the bed, the bath's "B" under the basin). Anything the plan
  // draws counts, a basin on the wall too; a lamp or a rug does not move it.
  const standing = shapes
    .filter((s) => onPlan(s, planId) && s.type !== 'room' && s.type !== 'wall' && s.type !== 'opening')
    .filter((s) => {
      const kind = getObjectDef(s)?.grammar?.kind;
      return !!getObjectDef(s) && kind !== 'light' && kind !== 'rug';
    })
    .flatMap((s) => {
      const b = objectBounds(s);
      if (!b) return [];
      return [[{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }]];
    });
  const out = new Map<string, RoomLabelPlacement>();
  for (const s of shapes) {
    if (s.type !== 'room' || !s.name || s.metadata?.isUnifiedObject || !onPlan(s, planId)) continue;
    const points = (s.coordinates as PolygonCoordinates).points;
    if (!points?.length) continue;
    // Only what stands in this room: the sofa beyond the wall never moves the hall's name, and the search stays small.
    const inRoom = standing.filter((box) => pointInPolygon({ x: (box[0].x + box[2].x) / 2, y: (box[0].y + box[2].y) / 2 }, points));
    const obstacles = [...partitions, ...inRoom.flatMap(edgesOf)];
    const spot = roomLabelAnchor(points, partitions, inRoom);
    const anchor = centredInRun(points, spot, obstacles, wallFaces);
    out.set(s.id, {
      anchor,
      span: roomLabelSpan(points, anchor, obstacles, wallFaces),
      label: roomLabelText(s, showAreaLabels, t),
      outdoor: roomRules(roomTypeOf(s).type).area === 'outdoor',
    });
  }
  return out;
}
