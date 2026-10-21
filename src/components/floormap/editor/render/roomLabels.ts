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
import { roomLabelAnchor } from '../geometry/roomLabel';

export type RoomLabelPlacement = { anchor: { x: number; y: number }; label: string; outdoor: boolean };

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
  const out = new Map<string, RoomLabelPlacement>();
  for (const s of shapes) {
    if (s.type !== 'room' || !s.name || s.metadata?.isUnifiedObject || !onPlan(s, planId)) continue;
    const points = (s.coordinates as PolygonCoordinates).points;
    if (!points?.length) continue;
    out.set(s.id, {
      anchor: roomLabelAnchor(points, partitions),
      label: roomLabelText(s, showAreaLabels, t),
      outdoor: roomRules(roomTypeOf(s).type).area === 'outdoor',
    });
  }
  return out;
}
