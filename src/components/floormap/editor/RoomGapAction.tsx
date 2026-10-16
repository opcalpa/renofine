/**
 * In a selected room's bar: "Dela rum" (a room boundary from wall to wall),
 * and for a room that does not follow its walls, the way to close its gap —
 * a slip is closed by growing the wall, a wider gap gets a room boundary
 * across it (room-boundaries-and-free-rooms, steps 1 and 3).
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Link2, Scissors, Spline, Waypoints } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { undo } from './core/executor';
import { isManualRoom, roomGap } from './geometry/roomGaps';

export function RoomGapAction({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const gap = roomGap(room, shapes, planId);
  const action = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
  const setShape = (manual: boolean) => {
    const label = manual ? t('floormap.roomGap.release', 'Forma golvytan för hand') : t('floormap.roomGap.follow', 'Låt golvytan följa väggarna');
    execute('shapes.update', {
      label,
      changes: [{
        id: room.id,
        updates: {
          metadata: manual
            ? { ...room.metadata, manualShape: true, boundToWalls: false, autoDetected: undefined, gapBridged: undefined }
            : { ...room.metadata, manualShape: undefined, boundToWalls: true },
        },
      }],
    });
    const now = useFloorMapStore.getState().shapes.find((s) => s.id === room.id);
    if (manual) toast.success(t('floormap.roomGap.released', 'Rummet har nu en egen form. Dra i hörnen.'), { action });
    else if (now?.metadata?.boundToWalls) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
    else toast.info(t('floormap.roomGap.followFailed', 'Inga slutna väggar runt rummet. Stäng glappet först.'), { action });
  };
  if (isManualRoom(room)) {
    return (
      <button
        type="button"
        onClick={() => setShape(false)}
        className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        title={t('floormap.roomGap.followHint', 'Rummet tar formen av väggarna runt det igen.')}
        data-testid="room-follow-walls"
      >
        <Waypoints className="h-3.5 w-3.5" />
        {t('floormap.roomGap.follow', 'Låt golvytan följa väggarna')}
      </button>
    );
  }
  const release = (
    <button
      type="button"
      onClick={() => setShape(true)}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('floormap.roomGap.releaseHint', 'Rummet slutar följa väggarna och får hörn att dra i. Ytan blir det du ritar.')}
      data-testid="room-release-shape"
    >
      <Spline className="h-3.5 w-3.5" />
      {t('floormap.roomGap.release', 'Forma golvytan för hand')}
    </button>
  );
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
  if (!gap) return <>{split}{release}</>;
  const mm = gap.mm.toLocaleString('sv-SE');
  if (!gap.close) {
    // Too wide to be a slip: a passage or an open side. A boundary across it closes the room.
    const [a, b] = gap.ends;
    const closeWithBoundary = () => {
      if (!b) return;
      execute('wall.draw', { points: [a, b], wallKind: 'boundary' });
      const meta = useFloorMapStore.getState().shapes.find((s) => s.id === room.id)?.metadata;
      if (meta?.boundToWalls && !meta.gapBridged) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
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
            {t('floormap.roomGap.boundary', 'Stäng glappet med en linje, ingen vägg ({{mm}} mm)', { mm })}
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
        {release}
      </>
    );
  }
  const extend = gap.kind === 'extend';
  const close = () => {
    execute('shapes.update', { label: t('floormap.roomGap.step', 'Stäng glappet'), changes: gap.close! });
    const meta = useFloorMapStore.getState().shapes.find((s) => s.id === room.id)?.metadata;
    if (meta?.boundToWalls && !meta.gapBridged) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
    else toast.info(t('floormap.roomGap.closedMore', 'Glappet är stängt. Rummet har fler glapp: markera det igen för att se nästa.'), { action });
  };
  return (
    <>
    <button
      type="button"
      onClick={close}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
      title={extend
        ? t('floormap.roomGap.extendHint', 'Väggen vid den röda punkten växer rakt fram tills den möter nästa vägg, så sluter väggarna rummet.')
        : t('floormap.roomGap.closeHint', 'Väggänden vid den röda punkten flyttas till nästa vägg, så sluter väggarna rummet.')}
      data-testid={extend ? 'room-gap-extend' : 'room-gap-close'}
    >
      <Link2 className="h-3.5 w-3.5" />
      {extend
        ? t('floormap.roomGap.extend', 'Förläng väggen till väggen ({{mm}} mm)', { mm })
        : t('floormap.roomGap.close', 'Stäng glappet ({{mm}} mm)', { mm })}
    </button>
    {split}
    {release}
    </>
  );
}
