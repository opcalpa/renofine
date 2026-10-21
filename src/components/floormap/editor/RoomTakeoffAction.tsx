/**
 * In a selected room's bar: "Mängder" (CW-F19). The room's quantities lived
 * one double-click away, in a row of Golvdetaljer that nobody opened; this
 * opens the room panel with that row already unfolded.
 */

import { useTranslation } from 'react-i18next';
import { Calculator } from 'lucide-react';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';

export function RoomTakeoffAction({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => useEditorUiStore.getState().setRoomPanelId(room.id, null, 'room-takeoff')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('roomTakeoffOpen.title', 'Vad rummet behöver: golv, vägg att måla, list, bänkskiva och stänkskiva. Räknat ur ritningen.')}
      data-testid="room-takeoff-open"
    >
      <Calculator className="h-3.5 w-3.5" />
      {t('roomTakeoffOpen.button', 'Mängder')}
    </button>
  );
}
