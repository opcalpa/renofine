/**
 * "Belysning under" on a wall cabinet (Carl 2026-12-07): spots or a strip
 * hidden under the cabinet, over the worktop. A choice on the cabinet, since
 * the light belongs to it; drawn as a lit strip under it and counted in metres.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { hasUnderLight, hasUnderLightChoice } from '../editor/objects/underLight';
import { Choice, Row } from './panelParts';

export function UnderLightRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!hasUnderLightChoice(shape)) return null;
  const on = hasUnderLight(shape);
  const label = (v: 'yes' | 'no') => (v === 'yes' ? t('underLight.yes', 'Ja') : t('underLight.no', 'Nej'));
  return (
    <Row
      id="object-under-light"
      label={t('underLight.row', 'Belysning under')}
      value={on ? t('underLight.on', 'Ja, lyser ner på bänken') : t('underLight.off', 'Nej')}
      unset={!on}
      open={open}
      onToggle={onToggle}
      hint={t('underLight.hint', 'Spotar eller list under skåpet som lyser ner på bänkskivan. Syns i väggvyn och i 3D, och räknas i meter i Mängder.')}
    >
      <Choice
        label={t('underLight.row', 'Belysning under')}
        options={(['yes', 'no'] as const).map((v) => ({ value: v, label: label(v) }))}
        value={on ? 'yes' : 'no'}
        onPick={(v) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, underLight: v === 'yes' || undefined } } })}
        disabled={disabled}
        testPrefix="under-light"
      />
    </Row>
  );
}
