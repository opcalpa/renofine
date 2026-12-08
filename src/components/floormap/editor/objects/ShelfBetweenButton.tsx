/**
 * "Hyllplan mellan" for two boards standing face to face (domen 1 dec): one click puts a shelf that fits between them,
 * halfway up, selected so the lift arrow takes it to its height. In the plan's row and in the 3D menu.
 */
import { useTranslation } from 'react-i18next';
import { PanelTopDashed } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { beginGesture, endGesture } from '../core/executor';
import { shelfBetween } from './boardSnap';

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function ShelfBetweenButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const fit = selected.length === 2 ? shelfBetween(selected[0], selected[1], shapes) : null;
  if (!fit) return null;
  return (
    <button
      className={className}
      data-testid="shelf-between"
      title={t('boards.shelfBetweenTitle', 'Lägg ett hyllplan som passar mellan skivorna: {{mm}} mm långt, lika djupt och tjockt som de. Flytta det upp eller ner med pilen ovanför.', { mm: fit.lengthMM })}
      onClick={() => {
        beginGesture('Hyllplan mellan');
        // A copy of one of the boards keeps its material; then it is laid down and given the shelf's measures.
        const [id] = execute('selection.duplicate', { ids: [selected[0].id], offset: { x: 0, y: 0 } }) ?? [];
        const copy = id ? useFloorMapStore.getState().shapes.find((s) => s.id === id) : undefined;
        if (copy) {
          const { boardMount: _mount, ...rest } = (copy.metadata ?? {}) as Record<string, unknown>;
          execute('shape.update', {
            id: copy.id,
            updates: { metadata: { ...rest, customWidthMM: fit.lengthMM, customDepthMM: fit.depthMM, elevationHeight: fit.thicknessMM, elevationBottom: fit.bottomMM } },
          });
          execute('object.moveTo', { id: copy.id, center: fit.center, rotation: fit.rotation, wallRelative: null });
          useFloorMapStore.getState().setSelectedShapeIds([copy.id]);
        }
        endGesture();
        onDone?.();
      }}
    >
      <PanelTopDashed className="h-4 w-4" />
      {t('boards.shelfBetween', 'Hyllplan mellan')}
    </button>
  );
}
