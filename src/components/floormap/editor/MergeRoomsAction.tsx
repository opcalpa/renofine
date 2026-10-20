/**
 * In the bar of two selected rooms side by side: "Slå ihop rummen" (BACKLOG planner-merge-rooms-2026-10-20).
 * The label says what goes: a room boundary only, or the wall between them. One Ångra step.
 */

import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { Combine } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { transaction, undo } from './core/executor';
import { mergeableRooms } from './geometry/mergeRooms';

/** Merge two rooms side by side as one Ångra step, select what is left, and say so. */
export function mergeRooms(rooms: FloorMapShape[], merge: NonNullable<ReturnType<typeof mergeableRooms>>, t: TFunction): void {
  const label = t('floormap.mergeRooms.step', 'Slå ihop rum');
  transaction(label, () => execute('shape.delete', { ids: merge.walls.map((w) => w.id), confirmed: true }));
  const left = useFloorMapStore.getState().shapes.find((s) => rooms.some((r) => r.id === s.id) && s.type === 'room' && !s.metadata?.detached);
  if (left) useFloorMapStore.getState().setSelectedShapeIds([left.id]);
  toast.success(
    left
      ? t('floormap.mergeRooms.done', 'Ett rum nu: {{name}}, {{area}} m²', { name: left.name ?? '', area: (left.area ?? 0).toFixed(1).replace('.', ',') })
      : t('floormap.mergeRooms.doneNoRoom', 'Det som skilde rummen är borttaget'),
    { action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } }
  );
}

/** The button's words: what goes between the rooms. */
export const mergeLabel = (merge: NonNullable<ReturnType<typeof mergeableRooms>>, t: TFunction) =>
  merge.onlyBoundaries
    ? t('floormap.mergeRooms.button', 'Slå ihop rummen')
    : t('floormap.mergeRooms.buttonWall', 'Slå ihop rummen (väggen emellan tas bort)');

export function MergeRoomsAction({ rooms }: { rooms: FloorMapShape[] }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const merge = mergeableRooms(rooms, shapes);
  if (!merge) return null;
  return (
    <button
      type="button"
      onClick={() => mergeRooms(rooms, merge, t)}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('floormap.mergeRooms.hint', 'Rummen blir ett. Det större behåller namnet, det andras golv står kvar där det låg. Ångra tar tillbaka det.')}
      data-testid="merge-rooms"
    >
      <Combine className="h-3.5 w-3.5" />
      {mergeLabel(merge, t)}
    </button>
  );
}
