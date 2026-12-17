/**
 * The line over the plan and 3D while one room is shown alone (editor/roomFocus.ts): which room, a way to the next
 * one without leaving, and the way back to the whole home. It ends by itself when the room is gone or the plan
 * changes, and the wall view takes the room it opens.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { useViewJump } from './viewJump';
import { focusableRooms, showOnlyRoom, showWholeHome } from './roomFocus';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export function RoomFocusBar() {
  const { t } = useTranslation();
  const focus = useEditorUiStore((s) => s.roomFocus);
  const isolated = useEditorUiStore((s) => s.isolatedGroupId);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const room = useFloorMapStore((s) => (focus ? s.shapes.find((x) => x.id === focus.roomId && x.type === 'room') : undefined));
  const shapes = useFloorMapStore((s) => s.shapes);
  const jumpedHere = useViewJump((s) => !!s.back);
  const roomPlan = room?.planId ?? null;

  // The room deleted or undone away, or another plan opened: nothing left to show alone.
  useEffect(() => {
    if (focus && (!room || (planId && roomPlan && roomPlan !== planId))) showWholeHome();
  }, [focus, room, planId, roomPlan]);

  // The möbel shown alone has its own line; the room comes back with it.
  if (!focus || !room || isolated) return null;
  const nameOf = (r: { name?: string }) => r.name?.trim() || t('floormap.roomFocus.unnamed', 'Rum utan namn');
  const others = focusableRooms(shapes, planId);
  return (
    <div
      data-testid="room-focus-bar"
      className={`absolute left-1/2 ${jumpedHere ? 'top-14' : 'top-3'} z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-white/95 py-1 pl-3 pr-1 text-sm shadow-sm`}
    >
      <span className="text-gray-600">{t('floormap.roomFocus.showing', 'Visar bara')}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="room-focus-switch"
            title={t('floormap.roomFocus.switchHint', 'Byt rum utan att visa hela bostaden')}
            className="flex items-center gap-0.5 rounded px-1.5 py-1 font-medium text-gray-900 hover:bg-gray-100"
          >
            {nameOf(room)}
            <ChevronDown className="h-3.5 w-3.5 text-gray-500" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="max-h-80 w-56 overflow-y-auto">
          {others.map((r) => (
            <DropdownMenuItem key={r.id} data-testid={`room-focus-pick-${r.id}`} disabled={r.id === room.id} onClick={() => showOnlyRoom(r.id)}>
              {nameOf(r)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="text-gray-300" aria-hidden>
        ·
      </span>
      <button
        type="button"
        data-testid="room-focus-exit"
        title={t('floormap.roomFocus.exitHint', 'Esc, när inget är markerat')}
        className="rounded px-2 py-1 font-medium text-primary hover:bg-primary/10"
        onClick={showWholeHome}
      >
        {t('floormap.roomFocus.exit', 'Visa hela bostaden')}
      </button>
    </div>
  );
}
