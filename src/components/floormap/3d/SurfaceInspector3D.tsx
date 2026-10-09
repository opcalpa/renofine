/**
 * Surfaces from the 3D view: click a floor and pick its material and the
 * room's wall colour with the same control the plan uses (RoomFinishInput),
 * so a pick is one undo step and lands in the room's details too. The 3D
 * scene repaints from the same fields.
 */
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { RoomFinishInput } from '../editor/RoomFinishInput';

export function SurfaceInspector3D() {
  const { t } = useTranslation();
  const selected = useFloorMapStore((s) => s.shapes.find((x) => x.id === s.selectedShapeId) ?? null);
  if (!selected || selected.type !== 'room') return null;
  return (
    <div
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-white/95 p-1.5 shadow-lg backdrop-blur-sm"
      data-testid="3d-surface-inspector"
    >
      <span className="px-2 text-xs font-medium text-gray-700">{selected.name || t('floormap.room', 'Rum')}</span>
      <RoomFinishInput room={selected} />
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
