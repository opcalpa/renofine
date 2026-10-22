/**
 * Självkontroll A: what an imported plan can tell is wrong about itself. A wall
 * read twice is found (and only then), an oversized room and furnishing outside
 * every room become rows with one button.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { checksFor, doubledWalls } from '@/components/floormap/editor/importSelfCheck';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, metadata: Record<string, unknown> = {}) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, metadata, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const rect = (x: number, y: number, w: number, h: number) => ({
  points: [{ x: x * K, y: y * K }, { x: (x + w) * K, y: y * K }, { x: (x + w) * K, y: (y + h) * K }, { x: x * K, y: (y + h) * K }],
});
// Each room in a spot of its own, side by side: rooms on top of each other are a check of their own (room_leak).
let spot = 0;
const room = (id: string, name: string, area: number, metadata: Record<string, unknown> = { importId: 'i' }) =>
  ({ id, type: 'room', planId: 'p', name, area, metadata, coordinates: rect(5000 * spot++, 0, 4000, 3000) }) as unknown as FloorMapShape;
const ids = (pairs: { drop: FloorMapShape; keep: FloorMapShape }[]) => pairs.map((p) => `${p.drop.id}>${p.keep.id}`);

test('a wall read twice, 30 mm apart, is one wall: the shorter goes', () => {
  const shapes = [wall('a', 0, 0, 4000, 0), wall('b', 200, 30, 3800, 30)];
  assert.deepEqual(ids(doubledWalls(shapes, new Set(['a', 'b']))), ['b>a']);
});

test('a room boundary lying on a real wall goes, even when it is the longer', () => {
  const shapes = [wall('w', 0, 0, 1000, 0), wall('g', 0, 0, 1000, 0, { wallKind: 'boundary' })];
  assert.deepEqual(ids(doubledWalls(shapes, new Set(['w', 'g']))), ['g>w']);
});

test('walls side by side, a short piece that continues a wall and a T are not doubles', () => {
  const shapes = [
    wall('a', 0, 0, 4000, 0),
    wall('side', 0, 100, 4000, 100), // the next wall over: 100 mm between centrelines
    wall('stub', 4000, 0, 4040, 0), // continues it
    wall('t', 2000, 0, 2000, 2000), // stands on it
  ];
  assert.deepEqual(doubledWalls(shapes, new Set(shapes.map((s) => s.id))), []);
});

test('two walls that were both there before the import are left alone', () => {
  const shapes = [wall('a', 0, 0, 4000, 0), wall('b', 0, 0, 4000, 0)];
  assert.deepEqual(doubledWalls(shapes, new Set()), []);
});

test('a sauna of 29 m² is a row; a living room of 25 m² is not', () => {
  const rows = checksFor('i', [room('s', 'Bastu', 29), room('v', 'Vardagsrum', 25)], 'p');
  assert.deepEqual(rows.map((r) => [r.shapeId, r.kind, r.choices[0].id]), [['s', 'room_size', 'reshape']]);
});

test('a row once settled is not asked again, nor rooms from another import', () => {
  const shapes = [room('s', 'Bastu', 29, { importId: 'i', checked: true }), room('t', 'Bastu', 29, { importId: 'other' })];
  assert.deepEqual(checksFor('i', shapes, 'p'), []);
});

test('furnishing far from every room is ONE row offering to remove all of it; inside or against a room it is not', () => {
  const obj = (id: string, x: number) =>
    ({ id, type: 'freehand', planId: 'p', name: 'Garderob', metadata: { importId: 'i', fixtureKind: 'wardrobe' }, coordinates: { x: x * K, y: 1000 * K, width: 600 * K, height: 600 * K } }) as unknown as FloorMapShape;
  const rows = checksFor('i', [{ ...room('r', 'Sovrum', 12, {}), coordinates: rect(0, 0, 4000, 3000) } as FloorMapShape, obj('in', 1000), obj('against', 4200), obj('out1', 9000), obj('out2', 9600)], 'p');
  assert.deepEqual(rows.map((r) => [r.shapeId, r.also, r.kind, r.choices[0].id]), [['out1', ['out2'], 'object_outside', 'remove']]);
});

test('a wall the drawing hardly draws is asked about before the rooms, removal first; a drawn one is not', async () => {
  const { questionsFor, WALL } = await import('@/components/floormap/editor/importQuestions');
  const shapes = [
    wall('guessed', 0, 0, 1000, 0, { importId: 'i', inkShare: 0.2 }),
    wall('drawn', 0, 0, 0, 1000, { importId: 'i', inkShare: 0.9 }),
    room('r', 'Rum 3', 12, { importId: 'i', importUnnamed: true }),
  ];
  const rows = questionsFor('i', shapes);
  assert.deepEqual(rows.map((r) => [r.shapeId, r.kind]), [['guessed', 'wall_ink'], ['r', 'room_name']]);
  assert.equal(rows[0].choices[0].id, WALL.remove);
});
