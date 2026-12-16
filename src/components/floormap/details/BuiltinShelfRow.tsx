/**
 * A built-in bookcase's Fack and Underskåp (Carl 16 dec: "justera boxarnas storlek höjd/bredd", "med eller utan
 * luckskåp undertill"). The boxes follow the bookcase's size: a wider box gives fewer of them, the size stays.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { BUILTIN_BOX_DEFAULT } from '../objectLibrary/grammar/decorRules';
import { Choice, Row } from './panelParts';

const BOX_WIDTHS = [300, 350, 400, 500, 600];
const BOX_HEIGHTS = [250, 300, 350, 400, 450];
type Base = 'none' | 'doors' | 'open';
const BASE_MM = 800;

interface RowProps {
  shape: FloorMapShape;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function BuiltinShelfRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  if (getObjectDef(shape)?.grammar?.kind !== 'builtin') return null;
  const choice = objectGrammarContext(shape).builtin ?? {};
  const box = choice.box ?? BUILTIN_BOX_DEFAULT;
  const base: Base = !choice.baseMM ? 'none' : choice.baseDoors === false ? 'open' : 'doors';
  const baseLabel = (b: Base) => t(`objectDetails.builtinBase.${b}`, { none: 'Utan', doors: 'Med luckor', open: 'Öppna' }[b]);
  const write = (next: typeof choice) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, builtin: { ...choice, ...next } } } });
  return (
    <Row
      id="builtin-shelf"
      label={t('objectDetails.builtinBoxes', 'Fack')}
      value={`${box.w} × ${box.h} mm · ${t('objectDetails.builtinBaseLabel', 'Underskåp')} ${baseLabel(base).toLowerCase()}`}
      open={open}
      onToggle={onToggle}
    >
      <Choice
        label={t('objectDetails.builtinBoxWidth', 'Fackets bredd, mm')}
        options={BOX_WIDTHS.map((w) => ({ value: String(w), label: String(w) }))}
        value={BOX_WIDTHS.includes(box.w) ? String(box.w) : null}
        hint={t('objectDetails.builtinBoxHint', 'Fack så nära det här måttet som bokhyllans storlek tillåter. Dra i handtagen för att göra hela hyllan större.')}
        onPick={(w) => write({ box: { ...box, w: Number(w) } })}
        disabled={disabled}
        testPrefix="builtin-box-width"
      />
      <Choice
        label={t('objectDetails.builtinBoxHeight', 'Fackets höjd, mm')}
        options={BOX_HEIGHTS.map((h) => ({ value: String(h), label: String(h) }))}
        value={BOX_HEIGHTS.includes(box.h) ? String(box.h) : null}
        onPick={(h) => write({ box: { ...box, h: Number(h) } })}
        disabled={disabled}
        testPrefix="builtin-box-height"
      />
      <Choice
        label={t('objectDetails.builtinBaseLabel', 'Underskåp')}
        options={(['none', 'doors', 'open'] as Base[]).map((b) => ({ value: b, label: baseLabel(b) }))}
        value={base}
        onPick={(b) => write(b === 'none' ? { baseMM: 0 } : { baseMM: choice.baseMM || BASE_MM, baseDoors: b === 'doors' })}
        disabled={disabled}
        testPrefix="builtin-base"
      />
    </Row>
  );
}
