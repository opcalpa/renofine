/** The words for an original: the ghost's label and the menu row say the same measure in every view. */
import type { TFunction } from 'i18next';
import type { OriginalGhost } from './originalParts';

const mm = (n: number) => Math.round(n).toLocaleString('sv-SE');

/** "900 × 2 100 mm" for an opening, "3 400 mm" for a wall. */
export function originalMeasure(t: TFunction, ghost: OriginalGhost): string {
  const { widthMM, heightMM } = ghost.original;
  return ghost.kind === 'opening'
    ? t('floormap.original.openingMeasure', '{{width}} × {{height}} mm', { width: mm(widthMM), height: mm(heightMM) })
    : t('floormap.original.wallMeasure', '{{length}} mm', { length: mm(widthMM) });
}

/** The ghost's label on the sheet. */
export const originalLabel = (t: TFunction, ghost: OriginalGhost): string =>
  ghost.label ?? t('floormap.original.label', 'I originalet {{measure}}', { measure: originalMeasure(t, ghost) });
