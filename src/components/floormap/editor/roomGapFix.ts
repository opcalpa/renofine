/**
 * Closing a room's gap, from the bar's button or a click on the dashed gap
 * line on the plan (blind review 16 Oct: the line looked clickable and did
 * nothing). A slip or a wall stopping short is closed with the walls; a wider
 * gap gets a line across it, no wall.
 */

import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';
import { undo } from './core/executor';
import { roomGap } from './geometry/roomGaps';

const t = (key: string, fallback: string) => i18n.t(key, fallback) as string;

/** Does what the bar offers for this room's gap. False when there is nothing to do. */
export function fixRoomGap(roomId: string): boolean {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const room = shapes.find((s) => s.id === roomId);
  const gap = room && roomGap(room, shapes, currentPlanId);
  if (!gap) return false;
  if (gap.close) execute('shapes.update', { label: t('floormap.roomGap.step', 'Stäng glappet'), changes: gap.close });
  else if (gap.ends.length === 2) execute('wall.draw', { points: gap.ends, wallKind: 'boundary' });
  else return false;
  const meta = useFloorMapStore.getState().shapes.find((s) => s.id === roomId)?.metadata;
  const action = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
  if (meta?.boundToWalls && !meta.gapBridged) toast.success(t('floormap.roomGap.closed', 'Rummet följer nu väggarna'), { action });
  else toast.info(t('floormap.roomGap.closedMore', 'Glappet är stängt. Rummet har fler glapp: markera det igen för att se nästa.'), { action });
  return true;
}
