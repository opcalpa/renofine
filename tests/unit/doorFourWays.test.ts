/**
 * Nattvandraren 18 dec: a door could swing only two of four ways; Vänd (F) and Gångjärn Vänster/Höger both mirrored it.
 * Gångjärn moves the hinge and keeps the side it opens to; F mirrors the whole door. Together: all four.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { doorLeaf } from '@/components/floormap/editor/geometry/openingGeometry';
import type { FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const door = { id: 'd', type: 'opening', planId: 'p', openingKind: 'door', openingDirection: 'left', coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 } } as unknown as FloorMapShape;
const placement = { edgeStart: { x: 0, y: 0 }, edgeEnd: { x: 90, y: 0 }, widthWorld: 90, frame: { u: { x: 1, y: 0 }, n: { x: 0, y: 1 } } };

/** Which jamb the hinge is at, and which side of the wall the leaf opens to. */
function leaf() {
  const d = getShapes().find((s) => s.id === 'd')!;
  const l = doorLeaf(placement, d.openingDirection, d.metadata?.swingSide as 'left' | 'right' | undefined);
  return `${l.hinge.x === 0 ? 'start' : 'end'}/${l.leafEnd.y > 0 ? '+n' : '-n'}`;
}

test('Gångjärn moves the hinge and keeps the side the door opens to', () => {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [door] });
  resetHistory();
  assert.equal(leaf(), 'start/+n');
  execute('opening.setHinge', { id: 'd', side: 'right' });
  assert.equal(leaf(), 'end/+n');
  execute('opening.setHinge', { id: 'd', side: 'left' });
  assert.equal(leaf(), 'start/+n');
});

test('Gångjärn and Vänd together reach all four doors', () => {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [door] });
  resetHistory();
  const seen = new Set([leaf()]);
  execute('opening.setHinge', { id: 'd', side: 'right' });
  seen.add(leaf());
  execute('opening.flip', { id: 'd' });
  seen.add(leaf());
  execute('opening.setHinge', { id: 'd', side: 'right' });
  seen.add(leaf());
  assert.deepEqual([...seen].sort(), ['end/+n', 'end/-n', 'start/+n', 'start/-n']);
});
