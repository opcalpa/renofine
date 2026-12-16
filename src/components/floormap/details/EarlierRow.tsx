/**
 * "Tidigare" in a thing's details panel (Carl 16 dec: "borde inte versionshistorik finnas inne på objektets
 * detaljpanel?"): its earlier measures are facts about it, so the panel shows them as the menu does, from the same list
 * (editor/earlier/EarlierMenuRow.tsx). Last in the panel: history after what decides. Hidden when there is none.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { EarlierList, useEarlier } from '../editor/earlier/EarlierMenuRow';
import { Row } from './panelParts';

const ITEM = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100';

export function EarlierRow({ shape, open, onToggle }: { shape: FloorMapShape; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const { count } = useEarlier([shape]);
  if (!count) return null;
  return (
    <Row id="earlier" label={t('floormap.earlier.row', 'Tidigare')} value={t('floormap.earlier.count', '{{count}} lägen', { count })} open={open} onToggle={onToggle}>
      <div data-testid="details-earlier">
        <EarlierList selected={[shape]} itemClass={ITEM} />
      </div>
    </Row>
  );
}
