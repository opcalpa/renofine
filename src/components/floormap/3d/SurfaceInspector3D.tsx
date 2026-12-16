/**
 * The room's surfaces from the 3D view: click the floor and pick the room's floor material and wall colour with the
 * same control the plan uses (RoomFinishInput). One pick paints every wall in the room, is one undo step and lands in
 * the room's details too. A click on a wall shows the wall's own row and never this one beside it (dom 6 dec: one
 * row at a time, so it is always clear what is selected); the whole room is painted from the floor, or with the
 * question after the first wall ("Samma färg på 3 till väggar?").
 */
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { RoomFinishInput } from '../editor/RoomFinishInput';
import { RoomPhotosAction } from '../photos/RoomPhotosAction';

export function SurfaceInspector3D() {
  const { t } = useTranslation();
  const room = useFloorMapStore((s) => {
    const selected = s.shapes.find((x) => x.id === s.selectedShapeId);
    return selected?.type === 'room' ? selected : null;
  });
  if (!room) return null;
  return (
    <div
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-white/95 p-1.5 shadow-lg backdrop-blur-sm"
      data-testid="3d-surface-inspector"
    >
      <span className="px-2 text-xs font-medium text-gray-700">{room.name || t('floormap.room', 'Rum')}</span>
      <RoomFinishInput room={room} />
      <RoomPhotosAction room={room} />
      <button
        type="button"
        aria-label={t('common.close', 'Stäng')}
        onClick={() => useFloorMapStore.getState().setSelectedShapeId(null)}
        className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
