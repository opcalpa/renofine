/**
 * The row at the click in 3D (3D-ronden 8 dec, D1): a click on a thing shows what can be done with it, as in the plan,
 * so nobody has to know about the right-click. Facts in the row (colour, the board's stand), Rotera, Ta bort, and ⋯
 * that opens the same menu as a right-click, where Duplicera is (fakta i raden, verb i menyn, 10 dec). Hover shows, click picks, the row is the menu (dom 3 dec).
 */
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, RotateCw, Trash2 } from 'lucide-react';
import { useFloorMapStore } from '../../store';
import { execute } from '../../editor/core/commands';
import { deleteWithUndo } from '../../editor/core/deleteWithUndo';
import { objectColor } from '../../editor/objects/objectModel';
import { BoardStandButton } from '../../editor/objects/BoardStandButton';
import { CornerFormButton } from '../../editor/objects/CornerFormButton';

const shapesOf = (ids: string[]) => useFloorMapStore.getState().shapes.filter((s) => ids.includes(s.id));

const BUTTON = 'flex h-7 w-7 items-center justify-center rounded text-gray-600 hover:bg-gray-100 hover:text-gray-900';

interface Props {
  id: string;
  /** A whole furniture: what the row does goes to all its parts (blind review 8 dec: the furniture had no row). */
  ids?: string[];
  canRotate: boolean;
  /** Opens the menu at a point on the screen, as a right-click there. */
  onMenu: (x: number, y: number) => void;
}

export function SelectionRow3D({ id, ids, canRotate, onMenu }: Props) {
  const all = ids ?? [id];
  const { t } = useTranslation();
  const shape = useFloorMapStore((s) => s.shapes.find((x) => x.id === id));
  if (!shape) return null;
  const colour = objectColor(shape) ?? '#ffffff';
  const menuAt = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onMenu(r.left, r.bottom + 4);
  };
  return (
    <div
      data-testid="3d-selection-row"
      className="pointer-events-auto mx-auto mt-1 flex w-max items-center gap-0.5 rounded-md border border-gray-200 bg-white p-0.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button className={BUTTON} data-testid="3d-row-colour" title={t('floormap.3dRow.colour', 'Färg och utseende')} onClick={menuAt}>
        <span className="h-3.5 w-3.5 rounded-full border border-gray-300" style={{ background: colour }} />
      </button>
      {canRotate && (
        <button className={BUTTON} data-testid="3d-row-rotate" title={t('floormap.selection.rotate90', 'Rotera 90°') + ' (R)'} onClick={() => execute('selection.rotate', { ids: all })}>
          <RotateCw className="h-4 w-4" />
        </button>
      )}
      {!ids && <BoardStandButton selected={[shape]} className="flex h-7 items-center gap-1 rounded px-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:text-gray-900" />}
      <CornerFormButton selected={ids ? shapesOf(ids) : [shape]} className="flex h-7 items-center gap-1 rounded px-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:text-gray-900" />
      <button className={`${BUTTON} hover:bg-red-50 hover:text-red-600`} data-testid="3d-row-delete" title={t('floormap.selection.delete', 'Ta bort (Delete)')} onClick={() => deleteWithUndo(all)}>
        <Trash2 className="h-4 w-4" />
      </button>
      <button className={BUTTON} data-testid="3d-row-more" title={t('floormap.3dRow.more', 'Mer (som högerklick)')} onClick={menuAt}>
        <MoreHorizontal className="h-4 w-4" />
      </button>
    </div>
  );
}
