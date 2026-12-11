/**
 * Two things selected: the free gap between them in the row, a fact you can type (Carl 10 dec). Shown only when they
 * face each other straight; the second picked moves.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import { applyPairGap, currentPairGap } from './applyPairGap';

export function PairGapField() {
  const { t } = useTranslation();
  // Re-read whenever the shapes or the selection change.
  useFloorMapStore((s) => s.shapes);
  useFloorMapStore((s) => s.selectedShapeIds);
  const gap = currentPairGap();
  const shown = gap ? String(gap.mm) : '';
  const [value, setValue] = useState(shown);
  const [refused, setRefused] = useState(false);
  useEffect(() => setValue(shown), [shown]);
  if (!gap) return null;
  const commit = () => {
    const n = parseInt(value, 10);
    if (Number.isFinite(n) && n >= 0 && n !== gap.mm) setRefused(!applyPairGap(n));
    else setValue(String(gap.mm));
  };
  const word = gap.axis === 'z' ? t('floormap.selection.pairGapHeight', 'Fritt mått i höjd') : t('floormap.selection.pairGap', 'Fritt mått mellan');
  return (
    <label className="flex items-center gap-1 pl-1.5 pr-2 text-xs text-gray-500" title={t('floormap.selection.pairGapHint', 'Skriv ett nytt mått: den senast markerade flyttas.')}>
      <span>{word}</span>
      <input
        type="number"
        min={0}
        step={1}
        data-testid="pair-gap"
        className="h-7 w-16 rounded-md border px-1.5 text-right text-xs tabular-nums text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        onChange={(e) => {
          setRefused(false);
          setValue(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setValue(String(gap.mm));
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      mm
      {refused && <span className="text-amber-700">{t('floormap.selection.pairGapRefused', 'den sitter på väggen och flyttas inte ut från den här')}</span>}
    </label>
  );
}
