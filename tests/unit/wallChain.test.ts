/** Dubbelklick = kedjan: walls end on end, through corners of two, never past a joint of three. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { wallChain } from '@/components/floormap/editor/geometry/wallChain';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, kind?: string) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K }, metadata: kind ? { wallKind: kind } : {} }) as unknown as FloorMapShape;

test('a room of four walls is one chain, from any of them', () => {
  const box = [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
  assert.deepEqual(wallChain('e', box, 'p').sort(), ['e', 'n', 's', 'w']);
  assert.equal(wallChain('e', box, 'p')[0], 'e');
});

test('the chain stops where three walls meet', () => {
  const ws = [wall('a', 0, 0, 2000, 0), wall('b', 2000, 0, 4000, 0), wall('c', 2000, 0, 2000, 2000), wall('d', 4000, 0, 4000, 2000)];
  assert.deepEqual(wallChain('b', ws, 'p').sort(), ['b', 'd']);
});

test('a T stem is not part of the wall it stands on', () => {
  const ws = [wall('host', 0, 0, 4000, 0), wall('stem', 2000, 0, 2000, 2000)];
  assert.deepEqual(wallChain('host', ws, 'p'), ['host']);
});

test('a room boundary does not carry the chain', () => {
  const ws = [wall('a', 0, 0, 2000, 0), wall('g', 2000, 0, 4000, 0, 'boundary'), wall('b', 4000, 0, 6000, 0)];
  assert.deepEqual(wallChain('a', ws, 'p'), ['a']);
});
