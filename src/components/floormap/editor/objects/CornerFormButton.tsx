/**
 * The corner's form in the row at the click (Carl 17 dec: "när ett skrivbord placerats i ett hörn så kan alternativet
 * dyka upp"): a desk with an end in a corner, Hörn → Snett hörn → Rak; a bookcase round a corner, Öppet → Dolt → Snett.
 * One press at a time, the button says what the press makes of it, as Ställ på kant. The same choices as Detaljer › Form
 * and Hörnet.
 */
import { useTranslation } from 'react-i18next';
import { CornerDownRight } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { beginGesture, endGesture } from '../core/executor';
import { cornerJoinOf, getObjectDef } from './objectModel';
import { deskAtCorner, deskFormOf, deskFormUpdates, nextDeskForm } from './deskForm';
import { setCornerLook } from '../../details/CornerRow';

type Look = 'open' | 'blind' | 'diag';
const nextLook = (l: Look): Look => (l === 'open' ? 'blind' : l === 'blind' ? 'diag' : 'open');

export function CornerFormButton({ selected, className }: { selected: FloorMapShape[]; className: string }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const joined = selected.find((s) => getObjectDef(s)?.grammar?.kind === 'builtin' && cornerJoinOf(s.metadata?.corner));
  if (joined) {
    const next = nextLook(cornerJoinOf(joined.metadata?.corner)!.look ?? 'open');
    const label = t(`objectDetails.cornerNext.${next}`, { open: 'Öppet hörn', blind: 'Dolt hörn', diag: 'Snett hörn' }[next]);
    return (
      <button
        className={className}
        data-testid="corner-form"
        title={t('objectDetails.cornerNextTitle', 'Hur hyllorna möts i hörnet. Samma val som Detaljer › Hörnet.')}
        onClick={() => {
          beginGesture(t('objectDetails.builtinCorner', 'Hörnet'));
          setCornerLook(joined, next);
          endGesture();
        }}
      >
        <CornerDownRight className="h-4 w-4" />
        {label}
      </button>
    );
  }
  if (selected.length !== 1) return null;
  const desk = selected[0];
  const def = getObjectDef(desk);
  if (!deskAtCorner(desk, shapes, def?.grammar?.kind === 'table' && def.wallBehavior.roundsCorner === 'form')) return null;
  const next = nextDeskForm(deskFormOf(desk));
  const label = t(`objectDetails.deskNext.${next}`, { corner: 'Hörnskrivbord', diag: 'Snett hörn', across: 'Tvärs över hörnet', square: 'Rakt skrivbord', round: 'Rund' }[next]);
  return (
    <button
      className={className}
      data-testid="corner-form"
      title={t('objectDetails.deskNextTitle', 'Gör skrivbordet till ett L i hörnet, snett eller rakt igen. Samma val som Detaljer › Form.')}
      onClick={() => {
        const updates = deskFormUpdates(desk, next, useFloorMapStore.getState().shapes);
        if (updates) execute('shape.update', { id: desk.id, updates });
      }}
    >
      <CornerDownRight className="h-4 w-4" />
      {label}
    </button>
  );
}
