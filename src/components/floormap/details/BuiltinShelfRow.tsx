/**
 * A built-in bookcase's Fack, Underskåp and the air round its openings (Carl 16–17 dec: "justera boxarnas storlek
 * höjd/bredd", "med eller utan luckskåp undertill", "marginaler till ytterkanter, dörrposten, tv osv"). The openings
 * themselves are read from the plan (builtinAround.ts): a desk, a TV or a door in its span. The boxes follow its size.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { useFloorMapStore } from '../store';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { wallRowObstacles } from '../editor/objects/fillToWall';
import { fitToWall, overDoors } from '../editor/objects/wallFit';
import { BUILTIN_BOX_DEFAULT } from '../objectLibrary/grammar/decorRules';
import type { BuiltinChoice } from '../objectLibrary/grammar/types';
import { DOOR_MARGIN_MM, HOLE_MARGIN_MM } from '../editor/objects/builtinAround';
import { Choice, Row } from './panelParts';

const BOX_WIDTHS = [300, 350, 400, 500, 600];
const BOX_HEIGHTS = [250, 300, 350, 400, 450];
type Base = 'none' | 'doors' | 'open';
const BASE_MM = 800;
/** Air round a desk or a TV in it, and the frame round a door, mm (builtinAround.ts). */
const MARGINS = [20, 40, 60, 80];
const FRAMES = [50, 70, 100];

interface RowProps {
  shape: FloorMapShape;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function BuiltinShelfRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  if (getObjectDef(shape)?.grammar?.kind !== 'builtin') return null;
  const choice = objectGrammarContext(shape).builtin ?? {};
  const box = choice.box ?? BUILTIN_BOX_DEFAULT;
  const base: Base = !choice.baseMM ? 'none' : choice.baseDoors === false ? 'open' : 'doors';
  const holes = choice.holes ?? [];
  const margin = choice.marginMM ?? HOLE_MARGIN_MM;
  const frame = choice.doorMarginMM ?? DOOR_MARGIN_MM;
  const around = holes.filter((n) => n.kind !== 'pass').length;
  const own = choice.cols?.length ?? 0;
  const lines = !!choice.lines?.length;
  const over = overDoors(shape);
  const doorOnWall = over || !!wallRowObstacles(shape, shapes)?.walkThrough.length;
  const baseLabel = (b: Base) => t(`objectDetails.builtinBase.${b}`, { none: 'Utan', doors: 'Med luckor', open: 'Öppna' }[b]);
  const write = (next: BuiltinChoice) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, builtin: { ...choice, ...next } } } });
  const value = [
    `${box.w} × ${box.h} mm`,
    base !== 'none' ? `${t('objectDetails.builtinBaseLabel', 'Underskåp')} ${baseLabel(base).toLowerCase()}` : null,
    around ? t('objectDetails.builtinAround', { count: around, defaultValue: '{{count}} öppningar' }) : null,
    over ? t('objectDetails.builtinOverDoorShort', 'över dörren') : null,
    own ? t('objectDetails.builtinOwnShort', { count: own, defaultValue: '{{count}} med eget mått' }) : null,
    lines ? t('objectDetails.builtinLinesShort', 'egna hyllplanshöjder') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Row id="builtin-shelf" label={t('objectDetails.builtinBoxes', 'Fack')} value={value} open={open} onToggle={onToggle}>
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
        onPick={(h) => write({ box: { ...box, h: Number(h) }, lines: undefined })}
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
      <Choice
        label={t('objectDetails.builtinOwn', 'Fackens mått')}
        options={[
          { value: 'own', label: t('objectDetails.builtinOwnKeep', 'Eget där du ändrat') },
          { value: 'same', label: t('objectDetails.builtinOwnSame', 'Alla lika') },
        ]}
        value={own || lines ? 'own' : 'same'}
        hint={t('objectDetails.builtinOwnHint2', 'Klicka en gång till på hyllan i väggvyn: på ett hyllplan markerar du hela linjen (Shift för fler) och flyttar den med handtaget, i ett fack drar du i fackets kanter.')}
        onPick={(v) => {
          if (v === 'same') write({ cols: undefined, lines: undefined });
        }}
        disabled={disabled}
        testPrefix="builtin-own"
      />
      <Choice
        label={t('objectDetails.builtinMargin', 'Luft runt skrivbord och TV, mm')}
        options={MARGINS.map((m) => ({ value: String(m), label: String(m) }))}
        value={MARGINS.includes(margin) ? String(margin) : null}
        hint={t('objectDetails.builtinMarginHint', 'Ställ ett skrivbord eller en TV mot väggen i bokhyllan så öppnar den sig runt den. Ett skrivbord blir en skiva utan ben.')}
        onPick={(m) => write({ marginMM: Number(m) })}
        disabled={disabled}
        testPrefix="builtin-margin"
      />
      {choice.corner && (
        <Choice
          label={t('objectDetails.builtinCorner', 'Hörnet')}
          options={[
            { value: 'open', label: t('objectDetails.builtinCornerOpen', 'Öppet') },
            { value: 'blind', label: t('objectDetails.builtinCornerBlind', 'Dolt') },
          ]}
          value={choice.corner.blind ? 'blind' : 'open'}
          hint={t('objectDetails.builtinCornerHint', 'Öppet: ett stort fack i hörnet som nås från båda håll. Dolt: varje hylla hel, hörnet bakom stängt, bra med luckor.')}
          onPick={(v) => {
            // Both pieces round the corner: the ones in its group marked for a corner.
            const peers = shape.groupId ? shapes.filter((s) => s.groupId === shape.groupId) : [shape];
            beginGesture(t('objectDetails.builtinCorner', 'Hörnet'));
            for (const s of peers) {
              const c = objectGrammarContext(s).builtin?.corner;
              if (!c) continue;
              const corner = { ...c, ...(v === 'blind' ? { blind: true } : {}) };
              if (v !== 'blind') delete corner.blind;
              execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, builtin: { ...(objectGrammarContext(s).builtin ?? {}), corner } } } });
            }
            endGesture();
          }}
          disabled={disabled}
          testPrefix="builtin-corner"
        />
      )}
      {doorOnWall && (
        <Choice
          label={t('objectDetails.builtinOverDoor', 'Över dörren')}
          options={[
            { value: 'yes', label: t('objectDetails.builtinOverDoorYes', 'Ja, hyllor över') },
            { value: 'no', label: t('objectDetails.builtinOverDoorNo', 'Nej, fram till dörren') },
          ]}
          value={over ? 'yes' : 'no'}
          hint={t('objectDetails.builtinOverDoorHint', 'Bokhyllan går vidare över dörren med en passage, och fyller väggen till nästa hörn.')}
          onPick={(v) => {
            beginGesture(t('objectDetails.builtinOverDoor', 'Över dörren'));
            fitToWall(shape.id, v === 'yes');
            endGesture();
          }}
          disabled={disabled}
          testPrefix="builtin-over-door"
        />
      )}
      {over && (
        <Choice
          label={t('objectDetails.builtinDoorMargin', 'Foder runt dörren, mm')}
          options={FRAMES.map((m) => ({ value: String(m), label: String(m) }))}
          value={FRAMES.includes(frame) ? String(frame) : null}
          onPick={(m) => write({ doorMarginMM: Number(m) })}
          disabled={disabled}
          testPrefix="builtin-door-margin"
        />
      )}
    </Row>
  );
}
