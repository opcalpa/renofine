/**
 * Form and Golvskydd on an open fireplace (dom 7 dec, Carl's fireplace at Furusundsgatan): the form is straight
 * or in a corner, the golvskydd the brick, stone, steel or glass in front of it. Both draw in the plan, the wall
 * view and 3D; the golvskydd's area is counted in Mängder.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { fireplaceFormUpdates, hearthOf, hearthWith, hearthWithMaterial, isCornerFireplace, isFireplace } from '../editor/objects/hearth';
import { HEARTH_MATERIALS, type HearthMaterial } from '../objectLibrary/grammar/types';
import { Choice, Row } from './panelParts';
import { MmField } from './ObjectDetailsPanel';

interface RowProps {
  shape: FloorMapShape;
  disabled?: boolean;
  openId: string | null;
  onToggle: (id: string) => void;
}

const MATERIAL_KEYS: Record<HearthMaterial, [string, string]> = {
  brick: ['hearth.brick', 'Tegel'],
  stone: ['hearth.stone', 'Sten'],
  steel: ['hearth.steel', 'Plåt'],
  glass: ['hearth.glass', 'Glas'],
};

export function FireplaceRows({ shape, disabled, openId, onToggle }: RowProps) {
  const { t } = useTranslation();
  if (!isFireplace(shape)) return null;
  const corner = isCornerFireplace(shape);
  const hearth = hearthOf(shape);
  const material = (m: HearthMaterial) => t(MATERIAL_KEYS[m][0], MATERIAL_KEYS[m][1]);

  const setForm = (toCorner: boolean) => {
    const updates = fireplaceFormUpdates(shape, toCorner);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };

  const hearthValue = hearth
    ? hearth.raisedMM > 0
      ? t('hearth.valueRaised', '{{material}}, {{front}} mm ut, {{raised}} mm upp', { material: material(hearth.material), front: hearth.frontMM, raised: hearth.raisedMM })
      : t('hearth.valueFlush', '{{material}}, {{front}} mm ut, i golvnivå', { material: material(hearth.material), front: hearth.frontMM })
    : t('hearth.none', 'Inget');

  return (
    <>
      <Row
        id="object-fireplace-form"
        label={t('hearth.form', 'Form')}
        value={corner ? t('hearth.formCorner', 'I hörn') : t('hearth.formStraight', 'Rak, mot väggen')}
        open={openId === 'object-fireplace-form'}
        onToggle={onToggle}
        hint={t('hearth.formHint', 'I hörn står spisen med baksidan mot två väggar och öppningen snett ut i rummet.')}
      >
        <Choice
          label={t('hearth.form', 'Form')}
          options={[
            { value: 'straight', label: t('hearth.formStraightShort', 'Rak') },
            { value: 'corner', label: t('hearth.formCornerShort', 'Hörn') },
          ]}
          value={corner ? 'corner' : 'straight'}
          onPick={(v) => setForm(v === 'corner')}
          disabled={disabled}
          testPrefix="fireplace-form"
        />
      </Row>
      <Row
        id="object-hearth"
        label={t('hearth.row', 'Golvskydd')}
        value={hearthValue}
        unset={!hearth}
        open={openId === 'object-hearth'}
        onToggle={onToggle}
        hint={t('hearth.hint', 'Det som ligger på golvet framför spisen så att golvet inte tar eld. Syns i planen, i väggvyn och i 3D, och räknas i m² i Mängder.')}
      >
        <Choice
          label={t('hearth.material', 'Material')}
          options={[...HEARTH_MATERIALS.map((m) => ({ value: m, label: material(m) })), { value: 'none', label: t('hearth.none', 'Inget') }]}
          value={hearth?.material ?? 'none'}
          onPick={(v) => execute('shape.update', { id: shape.id, updates: { metadata: hearthWithMaterial(shape, v === 'none' ? null : (v as HearthMaterial)) } })}
          disabled={disabled}
          testPrefix="hearth-material"
        />
        {hearth && (
          <>
            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5">
              <MmField
                label={t('hearth.front', 'Går ut framför')}
                value={hearth.frontMM}
                min={0}
                disabled={disabled}
                testId="hearth-front"
                onCommit={(frontMM) => execute('shape.update', { id: shape.id, updates: { metadata: hearthWith(shape, { frontMM }) } })}
              />
              <MmField
                label={t('hearth.raised', 'Höjd över golvet')}
                value={hearth.raisedMM}
                min={0}
                disabled={disabled}
                testId="hearth-raised"
                onCommit={(raisedMM) => execute('shape.update', { id: shape.id, updates: { metadata: hearthWith(shape, { raisedMM }) } })}
              />
            </div>
            <Choice
                label={t('hearth.edge', 'Kant')}
                options={[
                  { value: 'straight', label: t('hearth.edgeStraight', 'Rak') },
                  { value: 'round', label: t('hearth.edgeRound', 'Rundad') },
                ]}
                value={hearth.round ? 'round' : 'straight'}
                onPick={(v) => execute('shape.update', { id: shape.id, updates: { metadata: hearthWith(shape, { round: v === 'round' }) } })}
                disabled={disabled}
                testPrefix="hearth-edge"
              />
          </>
        )}
      </Row>
    </>
  );
}
