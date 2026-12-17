/**
 * Blanda färgerna (Carl 17 dec: "så att färgerna på alla markerade böcker på flera olika hyllor kan blandas, kanske en
 * knapp?"): in the row when something marked has books, and in its menu. One click, a new mix for all, one Ångra.
 */
import { useTranslation } from 'react-i18next';
import { Shuffle } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { booksToShuffle, shuffleBooks } from './shuffleBooks';

interface Props {
  selected: FloorMapShape[];
  className: string;
  /** The row's icon, the label as its tooltip. */
  iconOnly?: boolean;
  onDone?: () => void;
}

export function ShuffleBooksButton({ selected, className, iconOnly = false, onDone }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const things = booksToShuffle(selected, shapes);
  if (!things.length) return null;
  const label = t('floormap.selection.shuffleBooks', 'Blanda bokfärgerna');
  return (
    <button
      type="button"
      className={className}
      title={iconOnly ? label : undefined}
      data-testid="shuffle-books"
      onClick={() => {
        shuffleBooks(booksToShuffle(selected, useFloorMapStore.getState().shapes), label);
        onDone?.();
      }}
    >
      <Shuffle className="h-4 w-4" />
      {!iconOnly && label}
    </button>
  );
}
