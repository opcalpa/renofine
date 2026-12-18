/**
 * What was drawn without a connection is laid over the database's copy shape by shape: changed here wins, changed
 * only there is kept, and something removed on one side stays removed unless the other side changed it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeOfflineEdits } from '@/components/floormap/utils/offlineEdits';
import type { FloorMapShape } from '@/components/floormap/types';

const shape = (id: string, name = id): FloorMapShape => ({ id, type: 'rectangle', name, coordinates: { left: 0, top: 0, width: 1, height: 1 } }) as unknown as FloorMapShape;
const sign = (s: FloorMapShape) => String(s.name);
const baseOf = (shapes: FloorMapShape[]) => Object.fromEntries(shapes.map((s) => [s.id, sign(s)]));
const names = (shapes: FloorMapShape[]) => shapes.map((s) => `${s.id}:${s.name}`).sort();

const base = baseOf([shape('a'), shape('b'), shape('c')]);

test('keeps what was added and changed here', () => {
  const local = [shape('a', 'moved'), shape('b'), shape('c'), shape('new')];
  const database = [shape('a'), shape('b'), shape('c')];
  assert.deepEqual(names(mergeOfflineEdits(local, database, base, sign)), ['a:moved', 'b:b', 'c:c', 'new:new']);
});

test('keeps what someone else added and changed meanwhile', () => {
  const local = [shape('a', 'moved'), shape('b'), shape('c')];
  const database = [shape('a'), shape('b', 'theirs'), shape('c'), shape('door')];
  assert.deepEqual(names(mergeOfflineEdits(local, database, base, sign)), ['a:moved', 'b:theirs', 'c:c', 'door:door']);
});

test('what was removed here stays removed', () => {
  const local = [shape('a'), shape('b')];
  const database = [shape('a'), shape('b'), shape('c')];
  assert.deepEqual(names(mergeOfflineEdits(local, database, base, sign)), ['a:a', 'b:b']);
});

test('what was removed there stays removed, unless it was changed here', () => {
  const local = [shape('a', 'moved'), shape('b'), shape('c')];
  const database = [shape('c')];
  assert.deepEqual(names(mergeOfflineEdits(local, database, base, sign)), ['a:moved', 'c:c']);
});

test('removed here but changed there: it stays', () => {
  const local = [shape('a'), shape('b')];
  const database = [shape('a'), shape('b'), shape('c', 'theirs')];
  assert.deepEqual(names(mergeOfflineEdits(local, database, base, sign)), ['a:a', 'b:b', 'c:theirs']);
});
