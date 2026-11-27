/**
 * Se över ritningen after an import (Cowork varv 6, F605/F610/F612): walls a little
 * askew, a stub left over, and the picture under the plan still showing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { planSquare, slantedWalls, straightRun } from '@/components/floormap/editor/geometry/wallStraighten';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 100) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const box = (dy = 0) => [wall('top', 0, 0, 4000, dy), wall('right', 4000, dy, 4000, 3000), wall('bottom', 4000, 3000, 0, 3000), wall('left', 0, 3000, 0, 0)];
const kinds = (shapes: FloorMapShape[]) => planReview(shapes, 'p').map((f) => f.kind);

test('a square room has nothing askew', () => {
  assert.deepEqual(kinds(box()), []);
});

test('a wall 5 px on 300 off square is one row, and its corners go straight across onto its middle', () => {
  const shapes = box(60); // 60 mm on 4 m, ~0.86°
  const f = planReview(shapes, 'p').find((x) => x.kind === 'slant');
  assert.ok(f?.fix?.straighten);
  assert.deepEqual(f.shapeIds, ['top']);
  const run = straightRun(shapes, 'top')!;
  assert.deepEqual(run.ids, ['top']);
  const ys = run.moves.map((m) => m.to.y);
  assert.ok(ys.every((y) => Math.abs(y - 3) < 1e-9), 'on one line through its middle');
  assert.ok(run.moves.every((m) => m.to.x === m.at.x), 'straight across, never along');
});

test('a wall drawn in pieces on one line is set straight as one: one piece at a time would tip the next', () => {
  const shapes = [wall('a', 0, 0, 2000, 40), wall('b', 2000, 40, 4000, 0), wall('r', 4000, 0, 4000, 3000), wall('l', 0, 0, 0, 3000)];
  const run = straightRun(shapes, slantedWalls(shapes)[0].id)!;
  assert.deepEqual([...run.ids].sort(), ['a', 'b']);
  const ys = run.moves.map((m) => m.to.y);
  assert.ok(ys.every((y) => Math.abs(y - ys[0]) < 1e-9));
});

test('a whole plan drawn turned is square to itself', () => {
  const turn = (w: FloorMapShape, deg: number) => {
    const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const r = (deg * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
    const p = (x: number, y: number) => ({ x: x * co - y * si, y: x * si + y * co });
    const a = p(c.x1, c.y1), b = p(c.x2, c.y2);
    return { ...w, coordinates: { x1: a.x, y1: a.y, x2: b.x, y2: b.y } } as FloorMapShape;
  };
  const shapes = box().map((w) => turn(w, 2));
  assert.ok(Math.abs(planSquare(shapes) - 2) < 1e-6);
  assert.deepEqual(slantedWalls(shapes), []);
});

test('a bay at 30° is drawn on purpose, not askew', () => {
  assert.deepEqual(slantedWalls([...box(), wall('bay', 0, 0, 1000, 577)]), []);
});

test('a short piece standing on a wall with its other end free is a stub; Rätta takes it away', () => {
  const shapes = [...box(), wall('stub', 2000, 0, 2000, 134)];
  const f = planReview(shapes, 'p').find((x) => x.kind === 'stub');
  assert.deepEqual(f?.fix?.remove, ['stub']);
  assert.equal(f?.mm, 134);
});

test('a short piece with a door on it, or longer than 400 mm, is no stub', () => {
  const door = { id: 'd', type: 'door', planId: 'p', parentWallId: 'stub', coordinates: {} } as unknown as FloorMapShape;
  assert.ok(!kinds([...box(), wall('stub', 2000, 0, 2000, 300), door]).includes('stub'));
  assert.ok(!kinds([...box(), wall('long', 2000, 0, 2000, 900)]).includes('stub'));
});

test('the picture under a plan with named rooms is offered hidden; without rooms it is still being traced', () => {
  const image = { id: 'img', type: 'image', planId: 'p', coordinates: { x: 0, y: 0, width: 10, height: 10 } } as unknown as FloorMapShape;
  const room = { id: 'r', type: 'room', planId: 'p', name: 'Kök', coordinates: { points: [] } } as unknown as FloorMapShape;
  assert.ok(!kinds([image]).includes('underlay'));
  const f = planReview([image, room], 'p').find((x) => x.kind === 'underlay');
  assert.deepEqual(f?.fix?.changes, [{ id: 'img', updates: { hidden: true } }]);
  assert.ok(!kinds([{ ...image, hidden: true } as FloorMapShape, room]).includes('underlay'));
});

test('a stub is never offered to grow back onto the wall it stands on (it would shrink to nothing)', () => {
  assert.ok(!kinds([...box(), wall('stub', 2000, 3000, 2000, 2866)]).includes('corner'));
});

test('a room boundary drawn on a slant is a line, not a wall askew', () => {
  const boundary = { ...wall('b', 0, 0, 1000, 40), metadata: { wallKind: 'boundary' } } as FloorMapShape;
  assert.ok(!kinds([...box(), boundary]).includes('slant'));
});

test('a side of a room split at a T and read 100 and 150 mm is one row to confirm, never Rätta alla (Carl 27 nov, vägg 5 och 6)', async () => {
  const { FIX_ALL_KINDS } = await import('@/components/floormap/editor/review/planReview');
  const { mergeWalls } = await import('@/components/floormap/editor/geometry/wallMerge');
  const shapes = [wall('upper', 0, 0, 0, 533, 100), wall('lower', 0, 533, 0, 2032, 150), wall('stem', 0, 533, 2000, 533, 250)];
  const rows = planReview(shapes, 'p').filter((f) => f.kind === 'joint' || f.kind === 'inline');
  assert.equal(rows.length, 1);
  const f = rows[0];
  assert.equal(f.kind, 'joint');
  assert.deepEqual(f.text.vars, { a: '100', b: '150', keep: '150' });
  assert.ok(!FIX_ALL_KINDS.includes('joint'));
  const plan = mergeWalls(shapes[0], shapes[1], shapes, f.fix!.merge!)!;
  assert.equal(plan.keepId, 'lower');
  const kept = plan.changes.find((c) => c.id === 'lower')!.updates;
  assert.equal(kept.thicknessMM, 150);
});

test('walls on one line alike in thickness stay the inline row, not a joint row', () => {
  const shapes = [wall('upper', 0, 0, 0, 533), wall('lower', 0, 533, 0, 2032), wall('stem', 0, 533, 2000, 533, 250)];
  assert.deepEqual(kinds(shapes).filter((k) => k === 'joint' || k === 'inline'), ['inline']);
});

test('gaps the import closed with invisible boundaries are one row for the plan; Rätta draws only the piece in line (Carl 27 nov, Rum 5)', () => {
  const boundary = (id: string, x1: number, y1: number, x2: number, y2: number) =>
    ({ ...wall(id, x1, y1, x2, y2, 1), metadata: { wallKind: 'boundary' } }) as unknown as FloorMapShape;
  const room = { id: 'r5', type: 'room', planId: 'p', name: 'Rum 5', coordinates: { points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }] } } as unknown as FloorMapShape;
  const shapes = [
    room,
    wall('top', 0, 0, 4000, 0),
    wall('right', 4000, 0, 4000, 2760),
    boundary('inline', 4000, 2760, 4000, 3000), // the right wall stops 240 short of the bottom
    wall('bottom', 4000, 3000, 0, 3000),
    wall('left', 0, 3000, 0, 350),
    boundary('jog', 0, 350, 150, 0), // a slant across a jog: shown, not drawn
  ];
  const rows = planReview(shapes, 'p').filter((f) => f.kind === 'gap');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text.vars?.fixable, 1);
  assert.equal(rows[0].text.vars?.count, 2);
  assert.deepEqual(rows[0].fix?.changes.map((c) => c.id), ['inline']);
  assert.equal(rows[0].fix?.changes[0].updates.thicknessMM, 100);
  assert.equal((rows[0].fix?.changes[0].updates.metadata as { wallKind?: string }).wallKind, undefined);
});

test('a boundary as wide as a door is an opening, not a gap', () => {
  const shapes = [wall('a', 0, 0, 2000, 0), ({ ...wall('b', 2000, 0, 2900, 0, 1), metadata: { wallKind: 'boundary' } }) as unknown as FloorMapShape, wall('c', 2900, 0, 5000, 0)];
  assert.ok(!kinds(shapes).includes('gap'));
});

test('a boundary laid over a wall is no gap', () => {
  const shapes = [wall('a', 0, 0, 0, 3000), ({ ...wall('b', 0, 1000, 0, 1500, 1), metadata: { wallKind: 'boundary' } }) as unknown as FloorMapShape];
  assert.ok(!kinds(shapes).includes('gap'));
});
