/**
 * Trappa (stairRules.ts): what the stair is like to walk, in words — the steps
 * and their rise from the storey, the going from the run — and, for one that
 * turns, which way. The height in Mått is the storey, floor to floor.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { objectGrammarContext } from '../editor/objects/objectModel';
import { stairMeasures, type StairSpec } from '../objectLibrary/grammar/stairRules';
import type { ObjectSize } from '../editor/objects/objectSize';
import { Choice, Row } from './panelParts';

const TURNS = ['left', 'right'] as const;

export function StairRow({ shape, spec, size, disabled, open, onToggle }: { shape: FloorMapShape; spec: StairSpec; size: ObjectSize; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const m = stairMeasures(spec, { w: size.width, d: size.depth }, size.height);
  const turn = objectGrammarContext(shape).turn ?? spec.turn ?? 'right';
  const value = t('stair.value', '{{risers}} steg à {{rise}} mm', { risers: m.risers, rise: Math.round(m.riseMM) });
  const going = t('stair.going', 'Stegdjup {{going}} mm.', { going: Math.round(m.goingMM) });
  return (
    <Row id="object-stair" label={t('stair.title', 'Trappa')} value={value} open={open} onToggle={onToggle}>
      <p className="text-[11px] text-gray-500" data-testid="object-stair-hint">
        {going}{' '}
        {m.comfortable
          ? t('stair.comfortable', 'Bekväm att gå i. Höjden under Mått är våningshöjden, från golv till golv.')
          : spec.form === 'spiral'
            ? t('stair.steepSpiral', 'En spiraltrappa är trängre än en rak av naturen: stegen är djupast vid ytterkanten. En större diameter under Mått ger djupare steg.')
            : t('stair.steep', 'Brant eller trång: ett bekvämt steg är 150–200 mm högt och minst 250 mm djupt. Gör trappan längre eller ändra våningshöjden under Mått.')}
      </p>
      {/* Up and down are the same stair turned round (blind review: "spegla" did nothing on a straight stair). */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => execute('object.rotate', { id: shape.id, degrees: 180 })}
        className="mt-2 text-xs font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 hover:text-gray-900 disabled:opacity-40"
        data-testid="object-stair-reverse"
      >
        {t('stair.reverse', 'Vänd trappan: uppåt åt andra hållet')}
      </button>
      {spec.form !== 'straight' && (
        <div className="mt-2.5">
          <Choice
            label={t('stair.turn', 'Svänger åt')}
            options={TURNS.map((v) => ({ value: v, label: t(`stair.turns.${v}`, v === 'left' ? 'Vänster' : 'Höger') }))}
            value={turn}
            onPick={(v) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, stairTurn: v } } })}
            disabled={disabled}
            testPrefix="object-stair-turn"
          />
        </div>
      )}
    </Row>
  );
}
