/**
 * The marked shelf lines' height in the wall view's row (Carl 17 dec: shelves marked and set against the rest): the top
 * of the lowest marked shelf from the floor, typed; the others move along with it. "Alla lika" lays them even again.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { linesOf, movedLines, shelfTop, withLines } from '../editor/objects/builtinLines';
import { builtinChoiceOf } from '../editor/objects/builtinParts';

export function ShelfLineField({ shape }: { shape: FloorMapShape }) {
  const { t } = useTranslation();
  const marked = useEditorUiStore((s) => (s.builtinLines?.id === shape.id ? s.builtinLines : null));
  const fresh = useFloorMapStore((s) => s.shapes.find((x) => x.id === shape.id)) ?? shape;
  const of = marked ? linesOf(fresh) : null;
  const picked = marked && of ? marked.picked.filter((i) => of.lines[i] !== undefined) : [];
  if (!of || !picked.length) return null;
  const first = Math.min(...picked);
  const top = Math.round(shelfTop(of.lines[first]));
  const own = !!builtinChoiceOf(fresh).lines;

  const commit = (raw: string) => {
    const typed = parseInt(raw, 10);
    if (!Number.isFinite(typed) || typed === top) return;
    execute('shape.update', { id: shape.id, updates: { metadata: withLines(fresh, movedLines(of, picked, typed - top)) } });
  };

  return (
    <>
      <label className="flex items-center gap-1 text-xs text-gray-500" title={t('elevationRow.shelfLineTitle', 'Hyllplanets ovansida från golvet. Hela linjen flyttas, över alla fack.')}>
        <span data-testid="elevation-shelf-lines-count">
          {picked.length === 1 ? t('elevationRow.shelfLine', 'Hyllplan') : t('elevationRow.shelfLines', '{{n}} hyllplan', { n: picked.length })}
        </span>
        <input
          key={`${shape.id}-${top}`}
          type="number"
          data-testid="elevation-shelf-line-height"
          className="h-7 w-16 rounded-md border px-1.5 text-right text-xs text-gray-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
          defaultValue={top}
          step={10}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
          onBlur={(e) => commit(e.target.value)}
        />
        <span>{t('builtInHeight.fromFloor', 'mm från golvet')}</span>
      </label>
      {own && (
        <button
          type="button"
          className="h-7 rounded-md px-2 text-xs text-gray-700 hover:bg-gray-100"
          data-testid="elevation-shelf-lines-even"
          title={t('elevationRow.shelfLinesEvenTitle', 'Lägg alla hyllplan lika högt isär igen')}
          onClick={() => execute('shape.update', { id: shape.id, updates: { metadata: withLines(fresh, undefined) } })}
        >
          {t('objectDetails.builtinOwnSame', 'Alla lika')}
        </button>
      )}
    </>
  );
}
