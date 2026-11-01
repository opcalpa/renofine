/**
 * A typed thickness or height lands on the whole wall (asking mid-typing would lose the figure);
 * when the wall runs along more than one room the toast says so and narrows it: "Bara mot Kök" takes
 * the whole-wall step back and gives only that stretch the value (beslut 1 nov § 2).
 */
import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { latestStep, undo } from './core/executor';
import { listNames, wallParts, wallRoomNames, type WallSpan } from './geometry/wallSplit';
import { onWallPart } from './wallPartAction';

/** The stretches of one wall along a room each, when it runs along more than one; else none. */
export function partsOf(walls: FloorMapShape[]): WallSpan[] {
  if (walls.length !== 1) return [];
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return wallParts(walls[0], shapes, currentPlanId);
}

const roomOf = (part: WallSpan) => part.room?.name?.trim() || i18n.t('phase.thisRoom', 'rummet');

export function offerNarrow(wall: FloorMapShape, what: string, label: string, change: (piece: FloorMapShape) => void): void {
  const parts = partsOf([wall]).slice(0, 3);
  if (!parts.length) return;
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const rooms = listNames(wallRoomNames(wall, shapes, currentPlanId), i18n.t('common.and', 'och'));
  const step = latestStep();
  const id = `wall-narrow-${wall.id}`;
  toast(i18n.t('floormap.wallPart.whole', 'Hela väggen är {{what}} nu, mot {{rooms}}', { what, rooms }), {
    id,
    duration: 10000,
    // Down at the bottom: at the top it lay over the wall's own row, the thing it talks about.
    position: 'bottom-center',
    description: (
      <div className="mt-1 flex flex-wrap gap-1.5" data-testid="wall-narrow">
        {parts.map((part) => (
          <button
            key={`${part.t0}-${part.t1}`}
            type="button"
            className="rounded-md border px-2 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50"
            data-testid="wall-narrow-part"
            onClick={() => {
              toast.dismiss(id);
              if (!step || latestStep() !== step) {
                toast.info(i18n.t('floormap.trace.undoLater', 'Du har ändrat något efter steget. Ångra i verktygsraden tar tillbaka det senaste först.'));
                return;
              }
              undo();
              onWallPart(wall.id, part, label, change);
            }}
          >
            {i18n.t('floormap.wallPart.only', 'Bara mot {{room}}', { room: roomOf(part) })}
          </button>
        ))}
      </div>
    ),
    action: { label: i18n.t('common.undo', 'Ångra'), onClick: () => latestStep() === step && undo() },
  });
}

/** The rows under a type choice that asks first: a stretch each, then the whole wall. */
export function PartChoices({ parts, onPart, onWhole, rowClass }: { parts: WallSpan[]; onPart: (part: WallSpan) => void; onWhole: () => void; rowClass: string }) {
  return (
    <div className="ml-5 border-l pl-1" data-testid="wall-type-parts">
      {parts.map((part) => (
        <button key={`${part.t0}-${part.t1}`} role="menuitem" className={rowClass} data-testid="wall-type-part" onClick={() => onPart(part)}>
          {i18n.t('phase.onlyPart', 'Bara biten mot {{room}} (väggen delas)', { room: roomOf(part) })}
        </button>
      ))}
      <button role="menuitem" className={rowClass} data-testid="wall-type-whole" onClick={onWhole}>
        {i18n.t('phase.wholeWall', 'Hela väggen')}
      </button>
    </div>
  );
}
