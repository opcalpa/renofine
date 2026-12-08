/**
 * "Samma foder på 9 andra dörrar?" (domen 8 dec § 3): after a foder is set on a door or a window, the others of its
 * family that differ are offered the same in one step. Doors and windows are asked apart; an inner window is never in
 * it. A side set apart on a target (no foder, another width) stays: the question writes only the shared side.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useFloorMapStore } from '../store';
import { hasSill } from '../editor/geometry/openingGeometry';
import { isInnerWindow } from '../editor/geometry/openingName';
import { trimOf, type OpeningTrim } from '../editor/geometry/openingTrim';
import { samePaint } from '@/lib/paintColour';
import type { SiblingOffer } from './siblings';

type Family = 'door' | 'window';

function familyOf(o: FloorMapShape, shapes: FloorMapShape[]): Family | null {
  const kind = o.openingKind ?? 'door';
  if (kind === 'passage' || kind === 'niche') return null;
  if (hasSill(kind)) return isInnerWindow(o, shapes) ? null : 'window';
  return 'door';
}

const sameFront = (a: OpeningTrim, b: OpeningTrim) =>
  a.widthMM === b.widthMM && a.kind === b.kind && (a.color ?? null) === (b.color ?? null) && samePaint(a.paint, b.paint);

/** Write an opening's foder (one undo step inside a transaction). */
export function writeTrim(opening: FloorMapShape, trim: OpeningTrim): void {
  execute('shape.update', { id: opening.id, updates: { metadata: { ...opening.metadata, trim } } });
}

export function trimOffer(opening: FloorMapShape, shapes: FloorMapShape[], after: OpeningTrim, words: (t: OpeningTrim) => string, t: TFunction): SiblingOffer | null {
  const family = familyOf(opening, shapes);
  if (!family) return null;
  const others = shapes.filter(
    (s) =>
      s.type === 'opening' &&
      s.id !== opening.id &&
      (!opening.planId || !s.planId || s.planId === opening.planId) &&
      familyOf(s, shapes) === family &&
      !sameFront(trimOf(s, shapes).trim, after),
  );
  if (others.length === 0) return null;
  return {
    anchor: 'trim',
    questionKey: family === 'door' ? 'trimOffer.doors' : 'trimOffer.windows',
    questionFallback: family === 'door' ? 'Samma foder på {{count}} andra dörrar?' : 'Samma foder på {{count}} andra fönster?',
    values: { count: others.length },
    targets: others.map((o, i) => ({
      id: o.id,
      label: o.name?.trim() || (family === 'door' ? t('trimOffer.door', 'Dörr {{n}}', { n: i + 1 }) : t('trimOffer.window', 'Fönster {{n}}', { n: i + 1 })),
      current: words(trimOf(o, shapes).trim),
      apply: () => {
        const fresh = useFloorMapStore.getState().shapes;
        const now = fresh.find((s) => s.id === o.id) ?? o;
        const own = trimOf(now, fresh).trim;
        // Its own other side stays when it was set apart.
        writeTrim(now, { ...after, back: own.back ?? null });
      },
    })),
  };
}
