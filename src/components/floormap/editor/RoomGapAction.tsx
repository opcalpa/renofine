/**
 * In a selected room's bar: "Dela rum" (a room boundary across the room, also
 * one shaped by hand: it is cut on its own outline),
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
import { fixRoomGap } from './roomGapFix';
import { releaseRoomShape } from './roomShapeRelease';

/**
 * `part="bar"`: closing a gap and Dela rum, in the selection row. `part="more"`: the floor's shape by
 * hand or back to the walls, behind the row's ⋯ (avskalningen 31 okt).
 */
export function RoomGapAction({ room, part = 'all' }: { room: FloorMapShape; part?: 'all' | 'bar' | 'more' }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const gap = roomGap(room, shapes, planId);
  const action = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
  const setShape = (manual: boolean) => {
    const label = manual ? t('floormap.roomGap.release', 'Forma golvytan för hand') : t('floormap.roomGap.follow', 'Låt golvytan följa väggarna');
    if (manual) releaseRoomShape(room, label);
    else
      execute('shapes.update', {
        label,
        changes: [{ id: room.id, updates: { metadata: { ...room.metadata, manualShape: undefined, boundToWalls: true } } }],
      });
    const now = useFloorMapStore.getState().shapes.find((s) => s.id === room.id);
    // Down at the bottom: at the top it lay over the room's own row, the thing it talks about.
    if (manual) toast.success(t('floormap.roomGap.released', 'Rummet har nu en egen form. Dra i hörnen.'), { action, position: 'bottom-center' });
    else if (now?.metadata?.boundToWalls) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
    else toast.info(t('floormap.roomGap.followFailed', 'Inga slutna väggar runt rummet. Stäng glappet först.'), { action });
  };
  const split = (
    <button
      type="button"
      onClick={() => useFloorMapStore.getState().setActiveTool('room_split')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('floormap.roomSplit.hint', 'Klicka där linjen börjar och där den slutar, över rummet från kant till kant. Rummet blir två, utan att en vägg byggs.')}
      data-testid="room-split-start"
    >
      <Scissors className="h-3.5 w-3.5" />
      {t('floormap.roomSplit.button', 'Dela rum')}
    </button>
  );
  const bar = part !== 'more';
  const more = part !== 'bar';
  if (isManualRoom(room)) {
    return (
      <>
        {bar && split}
        {more && <button
          type="button"
          onClick={() => setShape(false)}
          className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
          title={t('floormap.roomGap.followHint', 'Rummet tar formen av väggarna runt det igen.')}
          data-testid="room-follow-walls"
        >
          <Waypoints className="h-3.5 w-3.5" />
          {t('floormap.roomGap.follow', 'Låt golvytan följa väggarna')}
        </button>}
      </>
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
  if (!gap) return <>{bar && split}{more && release}</>;
  const mm = gap.mm.toLocaleString('sv-SE');
  if (!gap.close) {
    // Too wide to be a slip: a passage or an open side. A boundary across it closes the room.
    const [a, b] = gap.ends;
    const closeWithBoundary = () => fixRoomGap(room.id);
    return (
      <>
        {bar && (b ? (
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
        ))}
        {bar && split}
        {more && release}
      </>
    );
  }
  const extend = gap.kind === 'extend';
  const close = () => fixRoomGap(room.id);
  return (
    <>
    {bar && <button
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
    </button>}
    {bar && split}
    {more && release}
    </>
  );
}
