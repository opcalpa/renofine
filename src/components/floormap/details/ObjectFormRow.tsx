/**
 * "Form" for a table or a rug: Kantig or Rund (library-shape-variants-2026-11-30). A square is Kantig with equal sides and
 * an oval is Rund with unequal ones, so the handles do the rest. One pick is one undo step; the size stays.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef } from '../editor/objects/objectModel';
import { Choice, Row } from './panelParts';
import { ART_MOTIFS, type ArtMotif } from '../objectLibrary/grammar/types';

type Form = 'square' | 'round';

export const hasForm = (shape: FloorMapShape) => ['table', 'rug'].includes(getObjectDef(shape)?.grammar?.kind ?? '');

export function ObjectFormRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  if (!hasForm(shape)) return null;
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
