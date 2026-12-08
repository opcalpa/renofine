/** How a board stands, one press at a time (Ligger → På kant → Står upp): in the row at the click and the 3D menu. */
import { useTranslation } from 'react-i18next';
import { RectangleHorizontal, RectangleVertical, Square } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { boardStandOf, nextStand, toggleBoardStand } from './boardStand';

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function BoardStandButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  const stands = selected.map(boardStandOf);
  if (!stands.length || stands.some((s) => s === null)) return null;
  // The button says what the press makes of it.
  const next = nextStand(stands[0] ?? 'flat');
  const Icon = next === 'edge' ? RectangleHorizontal : next === 'upright' ? RectangleVertical : Square;
  const label =
    next === 'edge' ? t('boards.stand', 'Ställ på kant') : next === 'upright' ? t('boards.standUp', 'Res upp') : t('boards.layDown', 'Lägg ner');
  const title =
    next === 'edge'
      ? t('boards.standTitle', 'Ställ skivan på kant, som en sockel eller en rygg. Längd, bredd och tjocklek är desamma.')
      : next === 'upright'
        ? t('boards.standUpTitle', 'Res skivan på kortändan, som en hyllsida. Längd, bredd och tjocklek är desamma.')
        : t('boards.layDownTitle', 'Lägg skivan ner. Längd, bredd och tjocklek är desamma.');
  return (
    <button
      className={className}
      data-testid="board-stand"
      title={title}
      onClick={() => {
        toggleBoardStand(selected.map((s) => s.id));
        onDone?.();
      }}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}
