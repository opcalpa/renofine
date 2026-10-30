/**
 * In the bar of two selected rooms side by side: "Slå ihop rummen" (BACKLOG planner-merge-rooms-2026-10-20).
 * A room boundary between them just goes. A real wall asks: keep it as a partition (it still stands, like a
 * shower wall, but no longer parts the floor: the default, since it is built) or take it away. One Ångra step.
 */

import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { ChevronDown, Combine } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { transaction, undo } from './core/executor';
import { mergeableRooms } from './geometry/mergeRooms';

/** Merge two rooms side by side as one Ångra step, select what is left, and say so. */
export function mergeRooms(rooms: FloorMapShape[], merge: NonNullable<ReturnType<typeof mergeableRooms>>, t: TFunction, keepWalls = false): void {
  const label = t('floormap.mergeRooms.step', 'Slå ihop rum');
  const isBoundary = (w: FloorMapShape) => w.metadata?.wallKind === 'boundary';
  const kept = keepWalls ? merge.walls.filter((w) => !isBoundary(w)) : [];
  transaction(label, () => {
    // A kept wall becomes a partition: it stands where it stood and the floor runs under it.
    for (const w of kept) execute('shape.update', { id: w.id, updates: { metadata: { ...w.metadata, wallKind: 'partition' } } });
    const gone = merge.walls.filter((w) => !kept.includes(w)).map((w) => w.id);
    if (gone.length) execute('shape.delete', { ids: gone, confirmed: true });
  });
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

const BUTTON_CLASS = 'flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900';

export function MergeRoomsAction({ rooms }: { rooms: FloorMapShape[] }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const merge = mergeableRooms(rooms, shapes);
  if (!merge) return null;
  if (!merge.onlyBoundaries) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={BUTTON_CLASS} data-testid="merge-rooms">
            <Combine className="h-3.5 w-3.5" />
            {t('floormap.mergeRooms.button', 'Slå ihop rummen')}
            <ChevronDown className="h-3 w-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuItem onSelect={() => mergeRooms(rooms, merge, t, true)} data-testid="merge-rooms-keep">
            <span className="flex min-w-0 flex-col whitespace-normal">
              <span className="text-sm">{t('floormap.mergeRooms.keep', 'Behåll väggen')}</span>
              <span className="text-[11px] text-muted-foreground">{t('floormap.mergeRooms.keepHint', 'Den står kvar som skiljevägg, som en duschvägg, men golvet blir ett rum.')}</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => mergeRooms(rooms, merge, t)} data-testid="merge-rooms-remove">
            <span className="flex min-w-0 flex-col whitespace-normal">
              <span className="text-sm">{t('floormap.mergeRooms.remove', 'Ta bort väggen emellan')}</span>
              <span className="text-[11px] text-muted-foreground">{t('floormap.mergeRooms.removeHint', 'Väggen rivs ur ritningen. Ångra tar tillbaka den.')}</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <button
      type="button"
      onClick={() => mergeRooms(rooms, merge, t)}
      className={BUTTON_CLASS}
      title={t('floormap.mergeRooms.hint', 'Rummen blir ett. Det större behåller namnet, det andras golv står kvar där det låg. Ångra tar tillbaka det.')}
      data-testid="merge-rooms"
    >
      <Combine className="h-3.5 w-3.5" />
      {mergeLabel(merge, t)}
    </button>
  );
}
