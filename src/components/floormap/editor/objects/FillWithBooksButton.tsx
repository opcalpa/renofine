/**
 * "Fyll med böcker" in a shelf's menu (Carl 16 dec): a row of books on every shelf, each row its own thing, one undo step.
 */
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { beginGesture, endGesture } from '../core/executor';
import { useFloorMapStore } from '../../store';
import { sizeMetadata } from './objectSize';
import { BOOKS_DEF_ID, bookRowsFor, holdsBooks } from './shelfBooks';

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function FillWithBooksButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  const shelves = selected.filter(holdsBooks);
  if (!shelves.length || shelves.length !== selected.length) return null;
  const rows = shelves.flatMap(bookRowsFor);
  if (!rows.length) return null;
  return (
    <button
      className={className}
      data-testid="fill-with-books"
      title={t('objectMenu.fillBooksTitle', 'Ställer en rad böcker på varje hylla. Varje rad går att flytta eller ta bort för sig.')}
      onClick={() => {
        beginGesture('Fyll med böcker');
        for (const row of rows) {
          execute('object.place', {
            definitionId: BOOKS_DEF_ID,
            center: row.center,
            rotation: row.rotation,
            metadata: { ...sizeMetadata({ width: row.width, depth: row.depth, height: row.height }), elevationBottom: row.bottom },
          });
        }
        endGesture();
        // The shelf stays the one selected: the books are there to look at, the shelf is what one was working on.
        useFloorMapStore.getState().setSelectedShapeIds(shelves.map((s) => s.id));
        onDone?.();
      }}
    >
      <BookOpen className="h-4 w-4" />
      {t('objectMenu.fillBooks', 'Fyll med böcker')}
      <span className="ml-auto text-xs tabular-nums text-muted-foreground">{rows.length}</span>
    </button>
  );
}
