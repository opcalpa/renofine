/**
 * The wall's band reaches the worker as text (surfaces-and-objects-in-all-three-views): each wall face's
 * lower band and paint (wall.sides) becomes a line in the room's instructions, "Vägg mot Kök: kakel till
 * 2 050 mm, ovanför målat NCS S 0502-Y", in words from the worker's locale.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractWallSideFinishes } from '../../supabase/functions/get-worker-data/wallRoomResolution';
import { wallFinishLines } from '@/components/worker/wallFinishLines';

// World units of a row read by the edge function: 1 = 10 mm. A 3 m wall along y = 0;
// its front (normal (-dy, dx) = +y) looks into Badrum, its back into Kök.
const row = (sides: Record<string, unknown>, metadata: Record<string, unknown> = {}) => ({
  id: 'w1',
  shape_type: 'wall',
  shape_data: { coordinates: { x1: 0, y1: 0, x2: 300, y2: 0 }, thicknessMM: 100, sides, metadata },
});
const box = (y0: number, y1: number) => [{ x: 0, y: y0 }, { x: 300, y: y0 }, { x: 300, y: y1 }, { x: 0, y: y1 }];
const rooms = [
  { id: 's-bad', roomId: 'bad', name: 'Badrum', points: box(5, 200) },
  { id: 's-kok', roomId: 'kok', name: 'Kök', points: box(-5, -300) },
];
const tiled = { lower: { material: 'tile', heightMM: 2050, color: '#f4f3ef' }, paint: { code: 'NCS S 0502-Y', brand: 'Alcro' } };

/** The fallbacks with their values filled in, as the Swedish locale says them. */
const t = (_key: string, fallback: string, options?: Record<string, unknown>) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(options?.[k] ?? ''));
const plain = (s: string) => s.replace(/\s/g, ' ');

test('the bathroom side tiled to 2 050 with paint above reads as one line toward the kitchen', () => {
  const finishes = extractWallSideFinishes([row({ front: tiled })], rooms, ['bad', 'kok']);
  assert.deepEqual(finishes, [
    { wallId: 'w1', roomId: 'bad', otherRoomName: 'Kök', lengthMM: 3000, band: { material: 'tile', heightMM: 2050 }, paint: 'NCS S 0502-Y · Alcro' },
  ]);
  assert.deepEqual(wallFinishLines(finishes, 'bad', t, 'sv-SE').map(plain), ['Vägg mot Kök: kakel till 2 050 mm, ovanför målat NCS S 0502-Y · Alcro']);
  assert.deepEqual(wallFinishLines(finishes, 'kok', t, 'sv-SE'), [], 'the kitchen side has nothing set');
});

test('each side goes to its own room; a room not assigned to the worker gets nothing', () => {
  const sides = { front: { lower: { material: 'panel', heightMM: 1200 } }, back: { paint: { code: 'NCS S 1002-Y' } } };
  const both = extractWallSideFinishes([row(sides)], rooms, ['bad', 'kok']);
  assert.deepEqual(wallFinishLines(both, 'bad', t, 'sv-SE').map(plain), ['Vägg mot Kök: panel till 1 200 mm']);
  assert.deepEqual(wallFinishLines(both, 'kok', t, 'sv-SE'), ['Vägg mot Badrum: målat NCS S 1002-Y']);
  assert.deepEqual(extractWallSideFinishes([row(sides)], rooms, ['bad']).map((f) => f.roomId), ['bad']);
});

test('an outer wall is named by its length; a wall that is torn out gets no finish; a bare colour is no line', () => {
  const outer = extractWallSideFinishes([row({ front: tiled })], [rooms[0]], ['bad']);
  assert.deepEqual(wallFinishLines(outer, 'bad', t, 'sv-SE').map(plain), ['Vägg 3,0 m utan rum bakom: kakel till 2 050 mm, ovanför målat NCS S 0502-Y · Alcro']);
  assert.deepEqual(extractWallSideFinishes([row({ front: tiled }, { phase: 'demolish' })], rooms, ['bad']), []);
  assert.deepEqual(extractWallSideFinishes([row({ front: { color: '#ffffff' } })], rooms, ['bad']), []);
});

test('the words come from the locale: the material and the joins are keys, not Swedish text', () => {
  const finishes = extractWallSideFinishes([row({ front: tiled })], rooms, ['bad']);
  const seen: string[] = [];
  const keys = (key: string, fallback: string, options?: Record<string, unknown>) => {
    seen.push(key);
    return t(key, fallback, options);
  };
  wallFinishLines(finishes, 'bad', keys, 'en');
  assert.deepEqual(seen.sort(), ['workerWalls.band', 'workerWalls.material.tile', 'workerWalls.paintAbove', 'workerWalls.toward']);
});

test('a face two rooms share: the room with its own band gets it, the other keeps the face\'s', () => {
  // The bath's side is the bar of a T: bath to x 150, WC beyond. Tiles only in the bath.
  const split = [
    { id: 's-bad', roomId: 'bad', name: 'Badrum', points: [{ x: 0, y: 5 }, { x: 145, y: 5 }, { x: 145, y: 200 }, { x: 0, y: 200 }] },
    { id: 's-wc', roomId: 'wc', name: 'WC', points: [{ x: 155, y: 5 }, { x: 300, y: 5 }, { x: 300, y: 200 }, { x: 155, y: 200 }] },
    rooms[1],
  ];
  const sides = { front: { paint: { code: 'NCS S 0502-Y' }, byRoom: { 's-bad': { lower: { material: 'tile', heightMM: 2050 } } } } };
  const finishes = extractWallSideFinishes([row(sides)], split, ['bad', 'wc', 'kok']);
  assert.deepEqual(wallFinishLines(finishes, 'bad', t, 'sv-SE').map(plain), ['Vägg mot Kök: kakel till 2 050 mm']);
  assert.ok(!finishes.some((f) => f.roomId === 'bad' && f.paint), 'the bath has its own, not the face\'s paint too');
  assert.deepEqual(wallFinishLines(finishes, 'wc', t, 'sv-SE').map(plain), ['Vägg mot Kök: målat NCS S 0502-Y']);
});
