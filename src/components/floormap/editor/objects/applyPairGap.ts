/**
 * Types the free gap between two selected things: the second (picked last) moves, one undo step. Shared by the plan's
 * row and the figure in 3D, so both move it the same way.
 */
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { objectSizeUpdates } from './objectSize';
import type { FloorMapShape } from '../../types';
import { moveForPairGap, pairGap, type PairGap } from './pairGap';

/** The two in the order they were picked, when exactly two things are selected. */
export function pickedPair(): { a: FloorMapShape; b: FloorMapShape } | null {
  const { selectedShapeIds } = useFloorMapStore.getState();
  if (selectedShapeIds.length !== 2) return null;
  const a = find(selectedShapeIds[0]);
  const b = find(selectedShapeIds[1]);
  return a && b ? { a, b } : null;
}

function find(id: string): FloorMapShape | undefined {
  return useFloorMapStore.getState().shapes.find((s) => s.id === id && s.type !== 'wall' && s.type !== 'opening' && s.type !== 'room');
}

export function currentPairGap(): PairGap | null {
  const p = pickedPair();
  return p ? pairGap(p.a, p.b) : null;
}

/** False when the second thing cannot move that way (a thing on a wall, straight out from it); then nothing changes. */
export function applyPairGap(mm: number): boolean {
  const p = pickedPair();
  if (!p || p.b.locked) return false;
  const shapes = useFloorMapStore.getState().shapes;
  const m = moveForPairGap(p.a, p.b, mm, shapes);
  if (!m) return false;
  if (m.kind === 'plan') {
    execute('object.moveTo', { id: p.b.id, ...m.move });
    return true;
  }
  const updates = objectSizeUpdates(p.b, { bottom: m.bottom }, shapes);
  if (!updates) return false;
  execute('shape.update', { id: p.b.id, updates });
  return true;
}
