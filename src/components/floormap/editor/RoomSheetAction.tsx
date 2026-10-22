/**
 * In a selected room's bar: "Rumsblad" (BACKLOG room-sheet). Opens the room
 * on one sheet, every wall view, its plan and its ceiling, the way it is sent
 * to the snickare, with the PDF one click away.
 */

import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';

export function RoomSheetAction({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => useEditorUiStore.getState().setDrawingSheet({ kind: 'room', roomId: room.id })}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('drawingSheet.roomSheetHint', 'Rummet på ett blad: alla väggar framifrån, planen med mått och taket. Går att ladda ner som PDF i skala.')}
      data-testid="room-sheet-open"
    >
      <FileText className="h-3.5 w-3.5" />
      {t('drawingSheet.roomSheet', 'Rumsblad (PDF)')}
    </button>
  );
}
