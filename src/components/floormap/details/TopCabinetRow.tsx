/**
 * "Överskåp" on a wardrobe (Carl 15 dec): Inget · Upp till taket. A choice on the wardrobe, saved on it; the
 * cupboard on top follows the ceiling (editor/objects/topCabinet.ts).
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useFloorMapStore } from '../store';
import { hasTopCabinetChoice, topCabinetOf, topCabinetUpdates, type TopCabinet } from '../editor/objects/topCabinet';
import { topCabinetMM } from '../editor/objects/objectModel';
import { Choice, Row } from './panelParts';

export function TopCabinetRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!hasTopCabinetChoice(shape)) return null;
  const now = topCabinetOf(shape);
  const mm = topCabinetMM(shape);
  const label = (v: TopCabinet) => (v === 'ceiling' ? t('topCabinet.ceiling', 'Upp till taket') : t('topCabinet.none', 'Inget'));
  const value =
    now === 'ceiling'
      ? t('topCabinet.ceilingValue', 'Upp till taket · {{mm}} mm', { mm: Math.round(mm).toLocaleString('sv-SE') })
      : label('none');
  const pick = (next: TopCabinet) => {
    const shapes = useFloorMapStore.getState().shapes;
    const fresh = shapes.find((s) => s.id === shape.id);
    const updates = fresh ? topCabinetUpdates(fresh, next, shapes) : null;
    if (updates) execute('shape.update', { id: shape.id, updates });
  };
  return (
    <Row id="object-top-cabinet" label={t('topCabinet.row', 'Överskåp')} value={value} unset={now === 'none'} open={open} onToggle={onToggle}>
      <Choice
        label={t('topCabinet.row', 'Överskåp')}
        options={(['none', 'ceiling'] as const).map((v) => ({ value: v, label: label(v) }))}
        value={now}
        hint={t(
          'topCabinet.hint',
          'Ett skåp ovanpå garderoben ända upp till taket, med lika många dörrar. Höjd under Mått är garderobens egen, som leverantören eller snickaren anger den; överskåpet fyller resten och följer taket. Syns i väggvyn och i 3D.'
        )}
        onPick={pick}
        disabled={disabled}
        testPrefix="top-cabinet"
      />
    </Row>
  );
}
