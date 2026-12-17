/**
 * A built-in bookcase's Fack, Underskåp and open places (Carl 16–17 dec: "justera boxarnas storlek höjd/bredd", "med
 * eller utan luckskåp undertill", "bygga in skrivbord, ha urholkad plats för TV, bygga över hyllor över dörrar"). The
 * boxes follow the bookcase's size: a wider box gives fewer of them, the size stays.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { useFloorMapStore } from '../store';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { objectSize } from '../editor/objects/objectSize';
import { wallRowObstacles } from '../editor/objects/fillToWall';
import { fitToWall, overDoors } from '../editor/objects/wallFit';
import { BUILTIN_BOX_DEFAULT } from '../objectLibrary/grammar/decorRules';
import type { BuiltinChoice, BuiltinNiche } from '../objectLibrary/grammar/types';
import { Choice, Row } from './panelParts';

const BOX_WIDTHS = [300, 350, 400, 500, 600];
const BOX_HEIGHTS = [250, 300, 350, 400, 450];
type Base = 'none' | 'doors' | 'open';
const BASE_MM = 800;
type Place = 'none' | 'desk' | 'tv';
type Side = 'left' | 'middle' | 'right';
/** A desk and a TV's open place, mm wide: a desk for one, a 55-inch screen with air round it. */
const NICHE_MM: Record<'desk' | 'tv', number> = { desk: 1200, tv: 1400 };
const SIDE_AT: Record<Side, number> = { left: 1 / 5, middle: 1 / 2, right: 4 / 5 };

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
  const niches = choice.niches ?? [];
  const place = niches.find((n) => n.kind !== 'pass');
  const placeKind: Place = place ? (place.kind as Place) : 'none';
  const width = objectSize(shape)?.width ?? 2400;
  const side: Side = !place ? 'middle' : place.at < width * 0.35 ? 'left' : place.at > width * 0.65 ? 'right' : 'middle';
  const over = overDoors(shape);
  const doorOnWall = over || !!wallRowObstacles(shape, shapes)?.walkThrough.length;
  const baseLabel = (b: Base) => t(`objectDetails.builtinBase.${b}`, { none: 'Utan', doors: 'Med luckor', open: 'Öppna' }[b]);
  const placeLabel = (p: Place) => t(`objectDetails.builtinPlace.${p}`, { none: 'Ingen', desk: 'Skrivbord', tv: 'TV' }[p]);
  const sideLabel = (s: Side) => t(`objectDetails.builtinSide.${s}`, { left: 'Vänster', middle: 'Mitten', right: 'Höger' }[s]);
  const write = (next: BuiltinChoice) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, builtin: { ...choice, ...next } } } });
  const writePlace = (kind: Place, at: Side) => {
    const passes = niches.filter((n) => n.kind === 'pass');
    const own: BuiltinNiche[] = kind === 'none' ? [] : [{ kind, at: Math.round(width * SIDE_AT[at]), width: NICHE_MM[kind] }];
    write({ niches: [...passes, ...own] });
  };
  const value = [
    `${box.w} × ${box.h} mm`,
    base !== 'none' ? `${t('objectDetails.builtinBaseLabel', 'Underskåp')} ${baseLabel(base).toLowerCase()}` : null,
    place ? placeLabel(placeKind) : null,
    over ? t('objectDetails.builtinOverDoorShort', 'över dörren') : null,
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
      <Choice
        label={t('objectDetails.builtinPlaceLabel', 'Inbyggt')}
        options={(['none', 'desk', 'tv'] as Place[]).map((p) => ({ value: p, label: placeLabel(p) }))}
        value={placeKind}
        hint={t('objectDetails.builtinPlaceHint', 'Ett skrivbord eller en öppen plats för TV:n, inbyggd mellan facken.')}
        onPick={(p) => writePlace(p as Place, side)}
        disabled={disabled}
        testPrefix="builtin-place"
      />
      {place && (
        <Choice
          label={t('objectDetails.builtinSideLabel', 'Var')}
          options={(['left', 'middle', 'right'] as Side[]).map((s) => ({ value: s, label: sideLabel(s) }))}
          value={side}
          onPick={(s) => writePlace(placeKind, s as Side)}
          disabled={disabled}
          testPrefix="builtin-side"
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
    </Row>
  );
}
