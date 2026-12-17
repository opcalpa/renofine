/**
 * In a selected room's bar: an eye that opens the room's views (Carl 17 dec: "litet enskilt öga ikon som låter en välja
 * Vy direkt för det rummet"). The same three rows as the room's menu (Väggvy, 3D, Gå), one click nearer.
 */
import { useTranslation } from 'react-i18next';
import { Box, Eye, Focus, Footprints, PanelTop } from 'lucide-react';
import { showOnlyRoom, showWholeHome } from './roomFocus';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { BUTTON_CLASS } from './FloatingSelectionInputs';

export function RoomViewAction({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  const ui = () => useEditorUiStore.getState();
  const focused = useEditorUiStore((s) => s.roomFocus?.roomId === room.id);
  const in3d = (walk: boolean) => {
    ui().setFocusRoomId(room.id);
    ui().setWalkRoomId(walk ? room.id : null);
    useFloorMapStore.getState().setViewMode('3d');
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={BUTTON_CLASS} title={t('floormap.selection.roomViews', 'Visa rummet: väggvy, 3D, gå runt eller bara rummet')} data-testid="room-views-open">
          <Eye className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-64">
        <DropdownMenuItem data-testid="room-views-wall" onClick={() => ui().setElevationRequest({ roomShapeId: room.id })}>
          <PanelTop className="mr-2 h-4 w-4" />
          {t('contextMenu.roomWallView', 'Väggvy: rummets väggar rakt framifrån')}
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="room-views-3d" onClick={() => in3d(false)}>
          <Box className="mr-2 h-4 w-4" />
          {t('contextMenu.room3d', '3D: se rummet i 3D')}
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="room-views-walk" onClick={() => in3d(true)}>
          <Footprints className="mr-2 h-4 w-4" />
          {t('contextMenu.roomWalk', 'Gå: stå i rummet och titta dig omkring')}
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="room-views-focus" onClick={() => (focused ? showWholeHome() : showOnlyRoom(room.id))}>
          <Focus className="mr-2 h-4 w-4" />
          {focused ? t('floormap.roomFocus.exit', 'Visa hela bostaden') : t('floormap.roomFocus.menu', 'Bara rummet: dölj resten av bostaden')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
