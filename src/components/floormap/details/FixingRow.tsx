/**
 * Fäste on a shelf (Carl 17 dec: "alternativ för väggställda hyllplan ... att sätta dom med konsoler"): Dolda konsoler ·
 * Synliga konsoler · Skena. The brackets follow the shelf's depth, rails are shared by shelves above each other, and on
 * rails the shelf stands a rail's depth off the wall (shelfFixing.ts). One pick, one Ångra.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { SHELF_FIXINGS, type ShelfFixing } from '../objectLibrary/grammar/fixingRules';
import { fixingOf, fixingUpdates, isWallShelf } from '../editor/objects/shelfFixing';
import { Choice, Row } from './panelParts';

export function FixingRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!isWallShelf(shape)) return null;
  const fixing = fixingOf(shape);
  const label = (f: ShelfFixing) => t(`objectDetails.fixing.${f}`, { hidden: 'Dolda konsoler', brackets: 'Synliga konsoler', rail: 'Skena' }[f]);
  return (
    <Row id="shelf-fixing" label={t('objectDetails.fixingLabel', 'Fäste')} value={label(fixing)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.fixingLabel', 'Fäste')}
        options={SHELF_FIXINGS.map((f) => ({ value: f, label: label(f) }))}
        value={fixing}
        hint={t('objectDetails.fixingHint', 'Skena: hyllan står 15 mm ut från väggen, hyllor över varandra delar skenorna.')}
        onPick={(f) => execute('shape.update', { id: shape.id, updates: fixingUpdates(shape, f, useFloorMapStore.getState().shapes) })}
        disabled={disabled}
        testPrefix="shelf-fixing"
      />
    </Row>
  );
}
