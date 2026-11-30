/**
 * Surfaces from the 3D view: click a floor, or a wall from inside a room, and
 * pick the room's floor material and wall colour with the same control the plan
 * uses (RoomFinishInput). One pick paints every wall in the room, is one undo
 * step and lands in the room's details too. The 3D scene repaints from the same
 * fields.
 */
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { create } from 'zustand';
import { useFloorMapStore } from '../store';
import { RoomFinishInput } from '../editor/RoomFinishInput';
import { roomsBesideWall, type WallSideKey } from '../editor/geometry/wallSides';

/** The wall face last clicked in 3D: the room on that side is the one the strip paints. */
export const useWallFace3D = create<{
  face: { wallId: string; side: WallSideKey } | null;
  set: (face: { wallId: string; side: WallSideKey } | null) => void;
}>((set) => ({ face: null, set: (face) => set({ face }) }));

export function SurfaceInspector3D({ planId }: { planId: string | null }) {
  const { t } = useTranslation();
  const face = useWallFace3D((s) => s.face);
  const room = useFloorMapStore((s) => {
    const selected = s.shapes.find((x) => x.id === s.selectedShapeId);
    if (!selected) return null;
    if (selected.type === 'room') return selected;
    if (selected.type !== 'wall' || face?.wallId !== selected.id) return null;
    return roomsBesideWall(selected, s.shapes, planId)[face.side];
  });
  if (!room) return null;
  return (
    <div
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-white/95 p-1.5 shadow-lg backdrop-blur-sm"
      data-testid="3d-surface-inspector"
    >
      <span className="px-2 text-xs font-medium text-gray-700">{room.name || t('floormap.room', 'Rum')}</span>
      <RoomFinishInput room={room} />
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
