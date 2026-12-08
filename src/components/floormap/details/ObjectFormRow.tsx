/**
 * "Form" for a table or a rug: Kantig or Rund (library-shape-variants-2026-11-30). A square is Kantig with equal sides and
 * an oval is Rund with unequal ones, so the handles do the rest. One pick is one undo step; the size stays.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef } from '../editor/objects/objectModel';
import { Choice, Row } from './panelParts';
import { ART_MOTIFS, LAMP_SHADES, PILLAR_FORMS, type ArtMotif, type LampShade, type PillarForm } from '../objectLibrary/grammar/types';
import { isPillar, pillarFormOfShape, pillarFormUpdates } from '../editor/objects/pillarForm';

type Form = 'square' | 'round';

export const hasForm = (shape: FloorMapShape) => ['table', 'rug', 'pillar'].includes(getObjectDef(shape)?.grammar?.kind ?? '');

export function ObjectFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!hasForm(shape)) return null;
  if (isPillar(shape)) return <PillarFormRow shape={shape} disabled={disabled} open={open} onToggle={onToggle} />;
  const form: Form = shape.metadata?.form === 'round' ? 'round' : 'square';
  const label = (f: Form) => (f === 'round' ? t('objectDetails.formRound', 'Rund') : t('objectDetails.formSquare', 'Kantig'));
  return (
    <Row id="object-form" label={t('objectDetails.form', 'Form')} value={label(form)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.form', 'Form')}
        options={(['square', 'round'] as Form[]).map((f) => ({ value: f, label: label(f) }))}
        value={form}
        hint={t('objectDetails.formHint', 'Lika mått ger kvadrat eller cirkel; dra i en sida för rektangel eller oval.')}
        onPick={(f) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, form: f === 'round' ? 'round' : undefined } } })}
        disabled={disabled}
        testPrefix="object-form"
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

/** "Motiv" for a painting (Carl 30 nov): abstract, lines or a landscape, set on the thing like Form. */
export function ObjectMotifRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (getObjectDef(shape)?.grammar?.kind !== 'artwork') return null;
  const motif: ArtMotif = shape.metadata?.motif === 'lines' || shape.metadata?.motif === 'landscape' ? shape.metadata.motif : 'abstract';
  const label = (m: ArtMotif) =>
    m === 'lines' ? t('objectDetails.motifLines', 'Linjer') : m === 'landscape' ? t('objectDetails.motifLandscape', 'Landskap') : t('objectDetails.motifAbstract', 'Abstrakt');
  return (
    <Row id="object-motif" label={t('objectDetails.motif', 'Motiv')} value={label(motif)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.motif', 'Motiv')}
        options={ART_MOTIFS.map((m) => ({ value: m, label: label(m) }))}
        value={motif}
        hint={t('objectDetails.motifHint', 'Syns på väggen och i 3D. Storleken ändrar du med handtagen.')}
        onPick={(m) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, motif: m === 'abstract' ? undefined : m } } })}
        disabled={disabled}
        testPrefix="object-motif"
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
  const label = (s: LampShade) => t(`objectDetails.lampShade.${s}`, { plafond: 'Plafond', globe: 'Glob', dome: 'Kupol', drum: 'Trumma', cone: 'Kon' }[s]);
  return (
    <Row id="object-lamp-shade" label={t('objectDetails.lampModel', 'Modell')} value={label(shade)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.lampModel', 'Modell')}
        options={LAMP_SHADES.map((s) => ({ value: s, label: label(s) }))}
        value={shade}
        hint={t('objectDetails.lampModelHint', 'Plafond sitter tätt mot taket; de andra hänger i sin sladd. Storleken ändrar du med handtagen.')}
        onPick={(s) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, lampShade: s === 'cone' ? undefined : s } } })}
        disabled={disabled}
        testPrefix="object-lamp-shade"
      />
    </Row>
  );
}
