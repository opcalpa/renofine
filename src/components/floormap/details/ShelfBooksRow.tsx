/**
 * Böcker on a bookcase, a built-in bookcase or a wall shelf (Carl 17 dec: "automatiskt kunna populera hyllplan och
 * bokhyllor ... i deras egenskaper? en toggle"): Ja fills every shelf, Nej empties it.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { hasBooks, holdsBooks, setBooks } from '../editor/objects/shelfBooks';
import { Choice, Row } from './panelParts';

export function ShelfBooksRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  if (!holdsBooks(shape)) return null;
  const on = hasBooks(shape, shapes);
  const label = (v: 'yes' | 'no') => (v === 'yes' ? t('shelfBooks.yes', 'Ja') : t('shelfBooks.no', 'Nej'));
  return (
    <Row
      id="object-books"
      label={t('shelfBooks.row', 'Böcker')}
      value={on ? t('shelfBooks.on', 'Ja, på hyllorna') : t('shelfBooks.off', 'Nej')}
      unset={!on}
      open={open}
      onToggle={onToggle}
      hint={t('shelfBooks.hint', 'Fyller hyllorna med böcker i blandade färger. Syns i väggvyn och i 3D.')}
    >
      <Choice
        label={t('shelfBooks.row', 'Böcker')}
        options={(['yes', 'no'] as const).map((v) => ({ value: v, label: label(v) }))}
        value={on ? 'yes' : 'no'}
        onPick={(v) => setBooks(shape, v === 'yes', useFloorMapStore.getState().shapes)}
        disabled={disabled}
        testPrefix="shelf-books"
      />
    </Row>
  );
}
