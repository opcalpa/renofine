/**
 * In a selected room's bar: "Dela rum" (a room boundary from wall to wall),
 * and for a room that does not follow its walls, the way to close its gap —
 * a slip is closed by growing the wall, a wider gap gets a room boundary
 * across it (room-boundaries-and-free-rooms, steps 1 and 3).
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Link2, Scissors } from 'lucide-react';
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
  const split = (
    <button
      type="button"
      onClick={() => useFloorMapStore.getState().setActiveTool('room_split')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('floormap.roomSplit.hint', 'Klicka där linjen börjar och där den slutar, från vägg till vägg. Rummet blir två, utan att en vägg byggs.')}
      data-testid="room-split-start"
    >
      <Scissors className="h-3.5 w-3.5" />
      {t('floormap.roomSplit.button', 'Dela rum')}
    </button>
  );
  if (!gap) return split;
  const mm = gap.mm.toLocaleString('sv-SE');
  if (!gap.close) {
    // Too wide to be a slip: a passage or an open side. A boundary across it closes the room.
    const [a, b] = gap.ends;
    const closeWithBoundary = () => {
      if (!b) return;
      execute('wall.draw', { points: [a, b], wallKind: 'boundary' });
      const bound = useFloorMapStore.getState().shapes.find((s) => s.id === room.id)?.metadata?.boundToWalls;
      const action = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
      if (bound) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
      else toast.info(t('floormap.roomGap.closedMore', 'Glappet är stängt. Rummet har fler glapp: markera det igen för att se nästa.'), { action });
    };
    return (
      <>
        {b ? (
          <button
            type="button"
            onClick={closeWithBoundary}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
            title={t('floormap.roomGap.boundaryHint', 'En rumsgräns, ingen vägg, läggs över glappet så att rummet sluts och följer väggarna.')}
            data-testid="room-gap-boundary"
          >
            <Link2 className="h-3.5 w-3.5" />
            {t('floormap.roomGap.boundary', 'Lägg en rumsgräns över glappet ({{mm}} mm)', { mm })}
          </button>
        ) : (
          <span
            className="flex h-8 items-center px-2 text-xs text-red-700"
            title={t('floormap.roomGap.wideHint', 'Väggarna runt rummet möts inte. Dra väggänden vid den röda punkten till nästa vägg, så följer rummet väggarna.')}
            data-testid="room-gap-wide"
          >
            {t('floormap.roomGap.wide', 'Glapp {{mm}} mm i väggarna', { mm })}
          </span>
        )}
        {split}
      </>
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
    <>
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
    {split}
    </>
  );
}
