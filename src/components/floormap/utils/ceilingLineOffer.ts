/**
 * Taklinjen i hela bostaden (domen 8 dec § 4, § 1): a choice in one room's Taket is followed by "Samma taklinje i 5
 * andra rum?", which writes the rooms' own ceilings in one step, as the skirting's question does. Every room counts:
 * the line is the painter's, wet rooms included.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { ceilingLineMM, ceilingOf } from '../editor/geometry/roomSurfaces';
import { useFloorMapStore } from '../store';
import type { SiblingOffer } from './siblings';

/** Write the ceiling line on a room, the rest of its ceiling as it is. */
export function writeCeilingLine(room: FloorMapShape, lineMM: number): void {
  const ceiling = { ...ceilingOf(room), lineMM: lineMM > 0 ? lineMM : null };
  execute('shape.update', { id: room.id, updates: { metadata: { ...room.metadata, ceiling } } });
}

export function ceilingLineOffer(room: FloorMapShape, shapes: FloorMapShape[], lineMM: number, words: (mm: number) => string, t: TFunction): SiblingOffer | null {
  if (lineMM <= 0) return null;
  const others = shapes.filter(
    (s) => s.type === 'room' && s.id !== room.id && (!room.planId || !s.planId || s.planId === room.planId) && ceilingLineMM(s) !== lineMM,
  );
  if (others.length === 0) return null;
  return {
    anchor: 'ceiling-line',
    questionKey: 'ceilingLine.same',
    questionFallback: 'Samma taklinje i {{count}} andra rum?',
    values: { count: others.length },
    targets: others.map((r) => ({
      id: r.id,
      label: r.name?.trim() || t('skirtingOffer.unnamed', 'Rum utan namn'),
      current: words(ceilingLineMM(r)),
      apply: () => writeCeilingLine(useFloorMapStore.getState().shapes.find((s) => s.id === r.id) ?? r, lineMM),
    })),
  };
}
