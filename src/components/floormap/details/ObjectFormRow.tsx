/**
 * "Form" for a table or a rug: Kantig or Rund (library-shape-variants-2026-11-30). A square is Kantig with equal sides and
 * an oval is Rund with unequal ones, so the handles do the rest. One pick is one undo step; the size stays.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef, objectDimensionsMM, objectHeightMM } from '../editor/objects/objectModel';
import { objectSizeUpdates, roundFormUpdates } from '../editor/objects/objectSize';
import { useFloorMapStore } from '../store';
import { Choice, Hint, Row } from './panelParts';
import { ObjectTiles } from './ObjectTiles';
import { ART_MOTIFS, LAMP_SHADES, PILLAR_FORMS, SOFA_ENDS, type ArtMotif, type LampShade, type PillarForm, type SofaEnd, type SofaShape } from '../objectLibrary/grammar/types';
import { SOFA_ARMS, armsOf, flippedEnds, isEndedSofa, sofaEndsOf, sofaEndsUpdates, withArms, withEnd, type SofaArms } from '../editor/objects/sofaEnds';
import { isPillar, pillarFormOfShape, pillarFormUpdates } from '../editor/objects/pillarForm';
import { DESK_BASES, TABLE_BASES, type TableBase } from '../objectLibrary/grammar/furnitureRules';
import { DESK_FORMS, deskFormOf, deskFormUpdates, type DeskForm } from '../editor/objects/deskForm';
import { ROD_FORMS, ROD_SIZES, isRod, rodFormOf, rodFormUpdates, rodLine, rodSectionLabel, rodSizeUpdates, type RodForm } from '../editor/objects/rodForm';

type Form = 'square' | 'round';

export const hasForm = (shape: FloorMapShape) => ['table', 'rug', 'pillar', 'rod', 'ottoman', 'chair'].includes(getObjectDef(shape)?.grammar?.kind ?? '');

export function ObjectFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!hasForm(shape)) return null;
  if (isPillar(shape)) return <PillarFormRow shape={shape} disabled={disabled} open={open} onToggle={onToggle} />;
  if (isRod(shape)) return <RodFormRow shape={shape} disabled={disabled} open={open} onToggle={onToggle} />;
  if (isCornerDesk(shape)) return <DeskFormRow shape={shape} disabled={disabled} open={open} onToggle={onToggle} />;
  const form: Form = shape.metadata?.form === 'round' ? 'round' : 'square';
  const label = (f: Form) => (f === 'round' ? t('objectDetails.formRound', 'Rund') : t('objectDetails.formSquare', 'Kantig'));
  return (
    <Row id="object-form" label={t('objectDetails.form', 'Form')} value={label(form)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.form', 'Form')}
        options={(['square', 'round'] as Form[]).map((f) => ({ value: f, label: label(f) }))}
        value={form}
        hint={t('objectDetails.formHint', 'Lika mått ger kvadrat eller cirkel; dra i en sida för rektangel eller oval.')}
        onPick={(f) => execute('shape.update', { id: shape.id, updates: f === 'round' ? roundFormUpdates(shape, useFloorMapStore.getState().shapes) : { metadata: { ...shape.metadata, form: undefined } } })}
        disabled={disabled}
        testPrefix="object-form"
      />
    </Row>
  );
}

/** A desk: it can be a corner desk too (Carl 17 dec, hörnskrivbord). */
const isCornerDesk = (shape: FloorMapShape) => {
  const def = getObjectDef(shape);
  return def?.grammar?.kind === 'table' && def.wallBehavior.roundsCorner === 'form';
};

/** Form on a desk: Kantig · Rund · Hörn · Snett hörn (deskForm.ts). */
export function DeskFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const form = deskFormOf(shape);
  const label = (f: DeskForm) => t(`objectDetails.deskForm.${f}`, { square: 'Kantig', round: 'Rund', corner: 'Hörn', diag: 'Snett hörn', across: 'Tvärs över hörnet' }[f]);
  return (
    <Row id="object-form" label={t('objectDetails.form', 'Form')} value={label(form)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.form', 'Form')}
        options={DESK_FORMS.map((f) => ({ value: f, label: label(f) }))}
        value={form}
        hint={t('objectDetails.deskFormHint', 'Hörn: ett L mot närmaste hörn. Snett: innerhörnet i 45°. Tvärs: en rak framkant över hörnet.')}
        onPick={(f) => {
          const updates = deskFormUpdates(shape, f, useFloorMapStore.getState().shapes);
          if (updates) execute('shape.update', { id: shape.id, updates });
        }}
        disabled={disabled}
        testPrefix="desk-form"
      />
    </Row>
  );
}

/**
 * A table's Ben (Carl 16 dec): Fyra ben, the default, Två pelare or En pelare. Every table, round or square;
 * the plan is the top seen from above and does not change. One pick is one undo step.
 */
export function TableBaseRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (getObjectDef(shape)?.grammar?.kind !== 'table') return null;
  // A desk on a wall can hang on brackets instead (Fäste, Carl 17 dec).
  const bases: TableBase[] = isCornerDesk(shape) && shape.wallRelative?.wallId ? [...TABLE_BASES, ...DESK_BASES] : [...TABLE_BASES];
  const base: TableBase = (bases as string[]).includes(shape.metadata?.tableBase as string) ? (shape.metadata!.tableBase as TableBase) : 'legs';
  // A corner desk stands on a leg under each outer corner of its top, five of them: not Fyra ben.
  const corner = deskFormOf(shape) !== 'square' && deskFormOf(shape) !== 'round';
  const label = (b: TableBase) =>
    b === 'legs' && corner
      ? t('objectDetails.tableBase.legsCorners', 'Ben i hörnen')
      : t(`objectDetails.tableBase.${b}`, { legs: 'Fyra ben', twin: 'Två pelare', pedestal: 'En pelare', brackets: 'Konsoler', bracketsTwo: 'Konsoler och två ben', bracketsLeg: 'Konsoler och ett ben', builtIn: 'Inbyggt i hyllan' }[b]);
  // In a built-in bookcase it is the bookcase's board (builtinAround.ts): the row says so and how to get the legs back.
  if (shape.metadata?.inBuiltin)
    return (
      <Row id="table-base" label={t('objectDetails.tableBaseLabel', 'Ben')} value={label('builtIn')} open={open} onToggle={onToggle}>
        <Hint text={t('objectDetails.tableBaseBuiltInHint', 'Skrivbordet står i en platsbyggd bokhylla och är en skiva mellan dess sidor. Flytta ut det så får det benen tillbaka.')} testId="table-base-built-in" />
      </Row>
    );
  return (
    <Row id="table-base" label={t('objectDetails.tableBaseLabel', 'Ben')} value={label(base)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.tableBaseLabel', 'Ben')}
        options={bases.map((b) => ({ value: b, label: label(b) }))}
        value={base}
        hint={bases.includes('bracketsTwo') ? t('objectDetails.tableBaseDeskHint', 'Två ben står vid framkantens ändar, så stolen och knäna får plats. Ett ben står mitt fram: bäst på ett bord ingen sitter vid.') : undefined}
        onPick={(b) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, tableBase: b === 'legs' ? undefined : b } } })}
        disabled={disabled}
        testPrefix="table-base"
      />
    </Row>
  );
}

/** A pillar's Form (domen 8 dec § 5): Rund · Halvrund · Kvartsrund · Kantig, the diameter kept. */
function PillarFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const form = pillarFormOfShape(shape) ?? 'round';
  const label = (f: PillarForm) =>
    t(`objectDetails.pillarForm.${f}`, { round: 'Rund', half: 'Halvrund', quarter: 'Kvartsrund', square: 'Kantig' }[f]);
  return (
    <Row id="object-form" label={t('objectDetails.form', 'Form')} value={label(form)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.form', 'Form')}
        options={PILLAR_FORMS.map((f) => ({ value: f, label: label(f) }))}
        value={form}
        hint={t('objectDetails.pillarFormHint', 'Halvrund står med den platta sidan mot väggen, kvartsrund i ett hörn. Diametern står kvar när du byter.')}
        onPick={(f) => {
          const updates = pillarFormUpdates(shape, f);
          if (updates) execute('shape.update', { id: shape.id, updates });
        }}
        disabled={disabled}
        testPrefix="pillar-form"
      />
    </Row>
  );
}

/** A stav's Form and section (domen 8 dec § 5), its value the line the shop sells it by: "Regel 45 × 45 · 2 100 mm". */
function RodFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const form = rodFormOf(shape.metadata);
  const dims = objectDimensionsMM(shape);
  const across = dims?.depth ?? 45;
  const up = objectHeightMM(shape) ?? 45;
  const material = typeof shape.metadata?.material === 'string' ? shape.metadata.material : null;
  const word = (key: string, fallback: string) => t(key, fallback);
  const label = (f: RodForm) =>
    t(`rod.form.${f}`, { square: 'Kantig', round: 'Rund', half: 'Halvrund', quarter: 'Kvartsrund', tube: 'Rör', angle: 'Vinkel' }[f]);
  const sizes = ROD_SIZES.map((z) => ({ ...z, key: `${z.form}-${z.across}-${z.up}` }));
  const current = sizes.find((z) => z.form === form && z.across === Math.round(across) && z.up === Math.round(up))?.key ?? '';
  return (
    <Row id="object-form" label={t('objectDetails.form', 'Form')} value={rodLine(form, across, up, dims?.width ?? 0, material, word)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.form', 'Form')}
        options={ROD_FORMS.map((f) => ({ value: f, label: label(f) }))}
        value={form}
        hint={t('rod.formHint', 'Måttet tvärs står kvar när du byter. Längden drar du i handtagen.')}
        onPick={(f) => execute('shape.update', { id: shape.id, updates: rodFormUpdates(shape, f, Math.round(across), Math.round(up)) })}
        disabled={disabled}
        testPrefix="rod-form"
      />
      <Choice
        label={t('rod.sizes', 'Vanliga mått, mm')}
        options={sizes.map((z) => ({ value: z.key, label: rodSectionLabel(z.form, z.across, z.up) }))}
        value={current}
        onPick={(key) => {
          const z = sizes.find((x) => x.key === key);
          if (z) execute('shape.update', { id: shape.id, updates: rodSizeUpdates(shape, z) });
        }}
        disabled={disabled}
        testPrefix="rod-size"
      />
    </Row>
  );
}

/**
 * "Motiv" for a painting (Carl 30 nov, more 16 dec: "profil porträtt, lite natur och olika varianter av abstrakt konst,
 * kanske svartvitt"): the common kinds of art as pictures, set on the thing like Form.
 */
export const MOTIF_LABELS: Record<ArtMotif, string> = {
  abstract: 'Abstrakt',
  lines: 'Linjer',
  arches: 'Bågar',
  portrait: 'Profil',
  botanical: 'Natur',
  landscape: 'Landskap',
  lineFace: 'Ansikte, svartvit',
  mountainBw: 'Berg, svartvit',
};

export function ObjectMotifRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  if (!def || def.grammar?.kind !== 'artwork') return null;
  const motif: ArtMotif = (ART_MOTIFS as string[]).includes(shape.metadata?.motif as string) ? (shape.metadata!.motif as ArtMotif) : 'abstract';
  const label = (m: ArtMotif) => t(`objectDetails.motifs.${m}`, MOTIF_LABELS[m]);
  return (
    <Row id="object-motif" label={t('objectDetails.motif', 'Motiv')} value={label(motif)} open={open} onToggle={onToggle}>
      <ObjectTiles
        tiles={ART_MOTIFS.map((m) => ({ id: m, def, label: label(m), ctx: { motif: m } }))}
        value={motif}
        view="elevation"
        onPick={(m) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, motif: m === 'abstract' ? undefined : m } } })}
        disabled={disabled}
        testPrefix="object-motif"
        label={t('objectDetails.motif', 'Motiv')}
      />
    </Row>
  );
}

/** "Modell" for a ceiling lamp or a pendant (Carl 30 nov): the typical shades, set on the lamp. */
export function ObjectLampShadeRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const spec = getObjectDef(shape)?.grammar;
  if (spec?.kind !== 'light' || (spec.form !== 'pendant' && spec.form !== 'ceiling')) return null;
  const shade: LampShade = (LAMP_SHADES as string[]).includes(shape.metadata?.lampShade as string) ? (shape.metadata!.lampShade as LampShade) : 'cone';
  const label = (s: LampShade) =>
    t(`objectDetails.lampShade.${s}`, { plafond: 'Plafond', globe: 'Glob', dome: 'Kupol', drum: 'Trumma', cone: 'Kon', triangle: 'Trekant', bell: 'Klocka', saucer: 'Tallrik', tube: 'Rör', linear: 'Linjär' }[s]);
  return (
    <Row id="object-lamp-shade" label={t('objectDetails.lampModel', 'Modell')} value={label(shade)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.lampModel', 'Modell')}
        options={LAMP_SHADES.map((s) => ({ value: s, label: label(s) }))}
        value={shade}
        hint={t('objectDetails.lampModelHint', 'Plafond sitter tätt mot taket; de andra hänger i sin sladd. Linjär blir en lång list över bordet. Storleken ändrar du med handtagen, längden i 3D med greppet under kåpan.')}
        onPick={(s) => execute('shape.update', { id: shape.id, updates: lampShadeUpdates(shape, s, useFloorMapStore.getState().shapes) })}
        disabled={disabled}
        testPrefix="object-lamp-shade"
      />
    </Row>
  );
}

/**
 * A sofa's ends (sofa-ends-and-corner, Carl 16 dec): Vänster and Höger, each Rak · Schäslong · Hörn, then which ends have
 * an armrest, and Vänd. Seen from the front, as the wall view draws it. One pick is one undo step.
 */
export function SofaEndsRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!isEndedSofa(shape)) return null;
  const ends = sofaEndsOf(shape);
  const label = (e: SofaEnd) => t(`objectDetails.sofaEnd.${e}`, { straight: 'Rak', chaise: 'Schäslong', corner: 'Hörn' }[e]);
  const armLabel = (a: SofaArms) => t(`objectDetails.sofaArms.${a}`, { both: 'Båda', left: 'Vänster', right: 'Höger', none: 'Inga' }[a]);
  const apply = (next: SofaShape) => {
    const updates = sofaEndsUpdates(shape, next, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };
  const flipped = flippedEnds(shape);
  const arms = armsOf(ends);
  return (
    <Row
      id="sofa-ends"
      label={t('objectDetails.sofaEnds', 'Ändar')}
      value={`${label(ends.left)} · ${label(ends.right)}${arms === 'both' ? '' : ` · ${t('objectDetails.sofaArmsShort', 'armstöd')} ${armLabel(arms).toLowerCase()}`}`}
      open={open}
      onToggle={onToggle}
      hint={t('objectDetails.sofaEndsHint', 'Vänster och höger sett framifrån. Schäslong eller Hörn gör soffan djupare framåt; ryggen står kvar.')}
    >
      {(['left', 'right'] as const).map((side) => (
        <Choice
          key={side}
          label={side === 'left' ? t('objectDetails.sofaLeft', 'Vänster') : t('objectDetails.sofaRight', 'Höger')}
          options={SOFA_ENDS.map((e) => ({ value: e, label: label(e) }))}
          value={ends[side]}
          onPick={(e) => apply(withEnd(ends, side, e))}
          disabled={disabled}
          testPrefix={`sofa-end-${side}`}
        />
      ))}
      <Choice
        label={t('objectDetails.sofaArmsLabel', 'Armstöd')}
        options={SOFA_ARMS.map((a) => ({ value: a, label: armLabel(a) }))}
        value={arms}
        onPick={(a) => apply(withArms(ends, a))}
        disabled={disabled}
        testPrefix="sofa-arms"
      />
      <button
        type="button"
        disabled={disabled || !flipped}
        onClick={() => flipped && apply(flipped)}
        data-testid="sofa-ends-flip"
        className="mt-3 h-7 rounded-full border border-gray-200 px-2.5 text-xs text-gray-700 hover:border-gray-400 hover:bg-gray-50 disabled:opacity-40"
      >
        {t('objectDetails.sofaFlip', 'Vänd')} <span className="text-gray-400">F</span>
      </button>
    </Row>
  );
}

/** A shade picked: a long bar (Linjär) gets a bar's size over the table, and leaving it gives the pendant's round 350 back. */
function lampShadeUpdates(shape: FloorMapShape, s: LampShade, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  const metadata = { ...shape.metadata, lampShade: s === 'cone' ? undefined : s };
  const was = shape.metadata?.lampShade === 'linear';
  const size = s === 'linear' && !was ? { width: 1200, depth: 120 } : was && s !== 'linear' ? { width: 350, depth: 350 } : null;
  if (!size) return { metadata };
  const sized = objectSizeUpdates({ ...shape, metadata }, size, shapes);
  return sized ? { ...sized, metadata: { ...metadata, ...sized.metadata } } : { metadata };
}
