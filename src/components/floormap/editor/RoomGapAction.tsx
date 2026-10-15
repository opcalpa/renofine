/**
 * In the selection bar of a room that does not follow its walls: close the
 * gap that keeps it free, or say how wide it is when it is no slip
 * (room-boundaries-and-free-rooms, step 3).
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Link2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { undo } from './core/executor';
import { roomGap } from './geometry/roomGaps';

export function RoomGapAction({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const gap = roomGap(room, shapes, planId);
  if (!gap) return null;
  const mm = gap.mm.toLocaleString('sv-SE');
  if (!gap.close) {
    return (
      <span
        className="flex h-8 items-center px-2 text-xs text-red-700"
        title={t('floormap.roomGap.wideHint', 'Väggarna runt rummet möts inte. Dra väggänden vid den röda punkten till nästa vägg, så följer rummet väggarna.')}
        data-testid="room-gap-wide"
      >
        {t('floormap.roomGap.wide', 'Glapp {{mm}} mm i väggarna', { mm })}
      </span>
    );
  }
  const close = () => {
    execute('shapes.update', { label: t('floormap.roomGap.step', 'Stäng glappet'), changes: gap.close! });
    const bound = useFloorMapStore.getState().shapes.find((s) => s.id === room.id)?.metadata?.boundToWalls;
    const action = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
    if (bound) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
    else toast.info(t('floormap.roomGap.closedMore', 'Glappet är stängt. Rummet har fler glapp: markera det igen för att se nästa.'), { action });
  };
  return (
    <button
      type="button"
      onClick={close}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
      title={t('floormap.roomGap.closeHint', 'Väggänden vid den röda punkten flyttas till nästa vägg, så sluter väggarna rummet.')}
      data-testid="room-gap-close"
    >
      <Link2 className="h-3.5 w-3.5" />
      {t('floormap.roomGap.close', 'Stäng glappet ({{mm}} mm)', { mm })}
    </button>
  );
}
