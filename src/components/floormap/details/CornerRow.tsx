/**
 * Hörnet (Carl 17 dec): how two pieces round a corner meet, a bookcase's or a desk's. Öppet: one box in the corner, or
 * a desk's square L. Dolt: each bookcase whole (with doors). Snett: a corner part with a 45° front, the second piece a
 * cut further along; a desk's top filled across the inside corner. Both pieces change in one step.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { cornerJoinOf, getObjectDef } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { CORNER_CUT_MM } from '../objectLibrary/grammar/builtinRules';
import type { CornerJoin } from '../objectLibrary/grammar/types';
import { Choice, Row } from './panelParts';

type Look = 'open' | 'blind' | 'diag';
const lookOf = (c: CornerJoin): Look => c.look ?? 'open';

/** The pieces round the corner a look is set on: the thing's group, those that meet in a corner. */
function peersOf(shape: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  const group = shape.groupId ? shapes.filter((s) => s.groupId === shape.groupId) : [shape];
  return group.filter((s) => cornerJoinOf(s.metadata?.corner));
}

/** Set the look on both pieces; a bookcase's second piece gives the Snett part room, or takes it back. */
export function setCornerLook(shape: FloorMapShape, look: Look): void {
  const shapes = useFloorMapStore.getState().shapes;
  for (const s of peersOf(shape, shapes)) {
    const c = cornerJoinOf(s.metadata?.corner)!;
    const corner: CornerJoin = { ...c };
    if (look === 'open') delete corner.look;
    else corner.look = look;
    let updates: Partial<FloorMapShape> = { metadata: { ...s.metadata, corner } };
    const shift = getObjectDef(s)?.grammar?.kind === 'builtin' && c.role === 'onto' ? (look === 'diag' ? -1 : 0) - (lookOf(c) === 'diag' ? -1 : 0) : 0;
    const width = objectSize(s)?.width ?? 0;
    if (shift && width + shift * CORNER_CUT_MM >= 300) {
      const sized = objectSizeUpdates(s, { width: width + shift * CORNER_CUT_MM }, shapes, { along: c.wallEnd === 'start' ? 'end' : 'start' });
      if (sized) updates = { ...sized, metadata: { ...(sized.metadata ?? s.metadata), corner } };
    }
    execute('shape.update', { id: s.id, updates });
  }
}

export function CornerRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  useFloorMapStore((s) => s.shapes);
  const c = cornerJoinOf(shape.metadata?.corner);
  if (!c) return null;
  const desk = getObjectDef(shape)?.grammar?.kind === 'table';
  const looks: Look[] = desk ? ['open', 'diag'] : ['open', 'blind', 'diag'];
  const label = (l: Look) =>
    l === 'open'
      ? desk
        ? t('objectDetails.cornerSquare', 'Rakt')
        : t('objectDetails.builtinCornerOpen', 'Öppet')
      : l === 'blind'
        ? t('objectDetails.builtinCornerBlind', 'Dolt')
        : t('objectDetails.cornerDiag', 'Snett');
  return (
    <Row id="corner-look" label={t('objectDetails.builtinCorner', 'Hörnet')} value={label(lookOf(c))} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.builtinCorner', 'Hörnet')}
        options={looks.map((l) => ({ value: l, label: label(l) }))}
        value={lookOf(c)}
        hint={
          desk
            ? t('objectDetails.cornerDeskHint', 'Snett: skivan fylls ut i innerhörnet med en kant i 45°, där man sitter.')
            : t('objectDetails.cornerHint', 'Öppet: ett stort fack i hörnet. Dolt: varje hylla hel, bra med luckor. Snett: en hörndel med front i 45°, den tar mer plats.')
        }
        onPick={(v) => {
          beginGesture(t('objectDetails.builtinCorner', 'Hörnet'));
          setCornerLook(shape, v);
          endGesture();
        }}
        disabled={disabled}
        testPrefix="corner-look"
      />
    </Row>
  );
}
