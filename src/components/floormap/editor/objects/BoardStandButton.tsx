/** "Ställ på kant" / "Lägg ner" for boards: in the plan's row at the click and in the 3D menu (omdömesmodellen 30 nov). */
import { useTranslation } from 'react-i18next';
import { RectangleHorizontal, RectangleVertical } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { boardStandOf, toggleBoardStand } from './boardStand';

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function BoardStandButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  const stands = selected.map(boardStandOf);
  if (!stands.length || stands.some((s) => s === null)) return null;
  const onEdge = stands[0] === 'edge';
  const Icon = onEdge ? RectangleHorizontal : RectangleVertical;
  return (
    <button
      className={className}
      data-testid="board-stand"
      title={onEdge ? t('boards.layDownTitle', 'Lägg skivan ner. Längd, bredd och tjocklek är desamma.') : t('boards.standTitle', 'Res skivan på kant, som en sida eller en sockel. Längd, bredd och tjocklek är desamma.')}
      onClick={() => {
        toggleBoardStand(selected.map((s) => s.id));
        onDone?.();
      }}
    >
      <Icon className="h-4 w-4" />
      {onEdge ? t('boards.layDown', 'Lägg ner') : t('boards.stand', 'Ställ på kant')}
    </button>
  );
}
