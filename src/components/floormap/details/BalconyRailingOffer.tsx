/**
 * A balcony drawn with walls: offer to make its outer edges railings, in one
 * click that one Cmd+Z takes back (room-type-field-and-rules: a type gives
 * suggestions, never force). An outer edge is a wall with this room on one
 * side, no room on the other and nothing opening in it; the facade toward the
 * home stays a wall.
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { undo } from '../editor/core/executor';
import { roomsBesideWall } from '../editor/geometry/wallSides';
import { isRailing, wallKindUpdates } from '../utils/wallKind';

export function outerEdgeWalls(room: FloorMapShape, shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  const opened = new Set(shapes.filter((s) => s.type === 'opening').map((s) => s.parentWallId));
  return shapes.filter((w) => {
    if (w.type !== 'wall' || isRailing(w) || opened.has(w.id)) return false;
    if (planId && w.planId && w.planId !== planId) return false;
    const { front, back } = roomsBesideWall(w, shapes, planId);
    return (front?.id === room.id && !back) || (back?.id === room.id && !front);
  });
}

export function BalconyRailingOffer({ room, shapes, planId, disabled }: { room: FloorMapShape; shapes: FloorMapShape[]; planId: string | null; disabled?: boolean }) {
  const { t } = useTranslation();
  const walls = outerEdgeWalls(room, shapes, planId);
  if (disabled || walls.length === 0) return null;
  const apply = () => {
    execute('shapes.update', {
      label: t('roomTypes.railingStep', 'Räcke'),
      changes: walls.map((w) => ({ id: w.id, updates: wallKindUpdates(w, 'railing') })),
    });
    toast.success(t('roomTypes.railingDone', '{{count}} kanter är nu räcke', { count: walls.length }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };
  return (
    <div className="px-4 py-3" data-testid="balcony-railing-offer">
      <p className="text-xs text-gray-700">
        {t('roomTypes.railingOffer', 'Balkongens {{count}} ytterkanter är ritade som väggar.', { count: walls.length })}
      </p>
      <button
        type="button"
        onClick={apply}
        data-testid="balcony-railing-apply"
        className="mt-2 flex h-8 w-full items-center justify-center rounded-md border text-sm text-gray-700 hover:bg-gray-50"
      >
        {t('roomTypes.railingApply', 'Gör dem till räcke, 1,1 m högt')}
      </button>
    </div>
  );
}
