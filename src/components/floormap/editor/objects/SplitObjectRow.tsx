/**
 * "Dela" in the menu of a board, a rod, a bench (Carl 11 dec: every view, every material by the metre): one row with
 * where the cut goes, in mm from the thing's left end, filled in from the click on the plan or else the middle. Enter
 * or the scissors cut there; the toast says the two lengths and has Ångra.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { undo } from '../core/executor';
import { objectSize } from './objectSize';
import { canSplitObject, MIN_SPLIT_PIECE_MM, splitAtFromPoint } from './splitObject';

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function SplitObjectRow({
  selected,
  at,
  className,
  onDone,
}: {
  selected: FloorMapShape[];
  /** The click on the plan, world units, when the view knows it. */
  at: { x: number; y: number } | null;
  className: string;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const shape = selected.length === 1 && canSplitObject(selected[0]) ? selected[0] : null;
  const [value, setValue] = useState(() => (shape ? String(splitAtFromPoint(shape, at) ?? '') : ''));
  if (!shape) return null;
  const width = objectSize(shape)?.width ?? 0;
  const mm = Number(value.replace(/\s/g, '').replace(',', '.'));
  const ok = Number.isFinite(mm) && mm >= MIN_SPLIT_PIECE_MM && width - mm >= MIN_SPLIT_PIECE_MM;

  const cut = () => {
    if (!ok) return;
    const id = execute('object.split', { id: shape.id, fromLeftMM: Math.round(mm), label: t('contextMenu.splitObjectUndo', 'Dela') });
    if (!id) return;
    toast.success(t('contextMenu.splitObjectDone', 'Två delar: {{a}} och {{b}} mm', { a: fmt(mm), b: fmt(width - mm) }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
    onDone?.();
  };

  return (
    <div className={`${className} cursor-default hover:bg-transparent`} data-testid="split-object-row">
      <button
        type="button"
        className="flex shrink-0 items-center gap-2 whitespace-nowrap disabled:opacity-40"
        data-testid="split-object"
        disabled={!ok}
        onClick={cut}
        title={t('contextMenu.splitObjectTitle', 'Dela i två delar, mätt från vänstra änden. Varje del går att ändra för sig.')}
      >
        <Scissors className="h-4 w-4" />
        {t('contextMenu.splitObjectAt', 'Dela vid')}
      </button>
      <input
        value={value}
        inputMode="numeric"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') cut();
        }}
        aria-label={t('contextMenu.splitObjectInput', 'Var den delas, mm från vänster')}
        data-testid="split-object-input"
        className="h-7 w-14 shrink-0 rounded border px-1.5 text-right text-sm tabular-nums"
      />
      <span className="whitespace-nowrap text-xs text-gray-500">{t('contextMenu.splitObjectOf', 'av {{mm}} mm', { mm: fmt(width) })}</span>
    </div>
  );
}
