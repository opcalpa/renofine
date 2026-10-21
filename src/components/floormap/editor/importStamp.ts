/**
 * The last step of a plan import: each wall and opening it placed remembers
 * how the import left it (`drawnAs`), after its own tidying (doubled walls
 * made one, slips closed). From here on, a difference is the user's hand.
 */

import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';
import { openingDrawnAsOf, wallAsOf } from './drawingOrigin';

export function stampAsDrawn(ids: ReadonlySet<string>, label: string): void {
  const changes: { id: string; updates: Partial<FloorMapShape> }[] = [];
  for (const s of useFloorMapStore.getState().shapes) {
    if (!ids.has(s.id)) continue;
    if (s.type === 'wall') changes.push({ id: s.id, updates: { metadata: { ...s.metadata, drawnAs: wallAsOf(s) } } });
    else if (s.type === 'opening') changes.push({ id: s.id, updates: { metadata: { ...s.metadata, drawnAs: openingDrawnAsOf(s) } } });
  }
  if (changes.length) execute('shapes.update', { label, changes });
}
