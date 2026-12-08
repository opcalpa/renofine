/**
 * The elcentral's groups reach the room's list: a socket's post says "grupp 3 · Kök, uttag · 16 A" in its detail,
 * so the electrician's list and the drawing say the same (room_items.detail, as the fridge's hinge does).
 * Called after a group change, with the shapes from before it.
 */
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { allCircuits, circuitLine, isPowered } from '../editor/objects/circuits';
import { updateRoomItemDetailForShape } from './roomItemLink';

export function mirrorCircuitsToList(before: FloorMapShape[]): void {
  const after = useFloorMapStore.getState().shapes;
  const now = new Map<string, string>();
  for (const { circuit } of allCircuits(after)) for (const id of circuit.feeds) now.set(id, circuitLine(circuit));
  const was = new Map<string, string>();
  for (const { circuit } of allCircuits(before)) for (const id of circuit.feeds) was.set(id, circuitLine(circuit));
  for (const s of after) {
    if (!isPowered(s)) continue;
    const a = now.get(s.id) ?? null;
    if (a !== (was.get(s.id) ?? null)) void updateRoomItemDetailForShape(s.id, 'grupp', a);
  }
}
