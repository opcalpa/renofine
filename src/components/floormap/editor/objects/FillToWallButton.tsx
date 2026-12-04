/**
 * "Fyll till väggen" in the menu at a cabinet (dom 3 dec § 4.1, the kitchen's A3): the row fills out with the same kind
 * of cabinet in one undo step, and a toast says how many and what is left as a passbit. The worktop follows of itself
 * (it is counted from the cabinets).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MoveHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { transaction, undo } from '../core/executor';
import { getObjectDef, worldFromWallRelative } from './objectModel';
import { fillToWallPlan } from './fillToWall';

/** Only what stands in a kitchen row: a cabinet on the floor or on the wall, on a wall. */
const fills = (s: FloorMapShape) => !!s.wallRelative && getObjectDef(s)?.grammar?.kind === 'cabinet';

/** Carry out the fill for one cabinet; returns how many were added and the passbits left, mm. */
export function fillToWall(id: string, label: string): { added: number; rests: number[] } {
  const shapes = useFloorMapStore.getState().shapes;
  const shape = shapes.find((s) => s.id === id);
  if (!shape || !shape.wallRelative) return { added: 0, rests: [] };
  const wall = shapes.find((s) => s.id === shape.wallRelative!.wallId);
  const sides = fillToWallPlan(shape, shapes);
  if (!wall || !sides.length) return { added: 0, rests: [] };
  let added = 0;
  transaction(label, () => {
    for (const side of sides) {
      for (const slot of side.slots) {
        const wallRelative = { ...shape.wallRelative!, distanceFromWallStart: slot.from, width: slot.width };
        const placed = worldFromWallRelative(wallRelative, wall);
        if (!placed) continue;
        const copy = structuredClone(shape);
        delete copy.roomId;
        execute('shape.add', {
          shape: {
            ...copy,
            id: uuidv4(),
            wallRelative,
            coordinates: { points: [placed.center, { x: placed.center.x + 1, y: placed.center.y + 1 }] },
            metadata: {
              ...copy.metadata,
              placementX: placed.center.x,
              placementY: placed.center.y,
              ...(slot.width !== shape.wallRelative!.width ? { customWidthMM: slot.width } : {}),
            },
          },
        });
        added++;
      }
    }
  });
  return { added, rests: sides.map((s) => s.restMM).filter((mm) => mm > 0) };
}

export function FillToWallButton({ selected, className, onDone }: { selected: FloorMapShape[]; className: string; onDone?: () => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const one = selected.length === 1 && fills(selected[0]) && !selected[0].locked ? selected[0] : null;
  const plan = useMemo(() => (one ? fillToWallPlan(one, shapes) : []), [one, shapes]);
  const count = plan.reduce((n, s) => n + s.slots.length, 0);
  if (!one || count === 0) return null;
  const run = () => {
    const { added, rests } = fillToWall(one.id, t('fillToWall.undo', 'Fyll till väggen'));
    onDone?.();
    if (!added) return;
    const rest = rests.length
      ? ' ' + t('fillToWall.rest', 'Kvar {{mm}} mm: passbit.', { mm: rests.map((mm) => mm.toLocaleString('sv-SE')).join(' + ') })
      : '';
    toast.success(t('fillToWall.done', '{{count}} skåp till, raden går till väggen.', { count: added }) + rest, {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };
  return (
    <button type="button" className={className} data-testid="fill-to-wall" onClick={run}>
      <MoveHorizontal className="h-4 w-4" />
      {t('fillToWall.row', 'Fyll till väggen ({{count}} skåp)', { count })}
    </button>
  );
}
