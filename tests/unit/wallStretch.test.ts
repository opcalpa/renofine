/**
 * A wall that moves keeps its corners (user test 14 Oct 2026): dragging a
 * whole wall stretches its neighbours, and a typed length pushes the far
 * wall so a rectangle stays a rectangle instead of becoming a trapezoid.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { constrainWallDrag, setWallLength, stretchMove, wallsDragged } from '@/components/floormap/editor/geometry/wallStretch';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';

const PX_PER_MM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PX_PER_MM } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({
    id,
    type: 'wall',
    planId: 'p',
    coordinates: { x1: x1 * PX_PER_MM, y1: y1 * PX_PER_MM, x2: x2 * PX_PER_MM, y2: y2 * PX_PER_MM },
    thicknessMM: 100,
  }) as FloorMapShape;

/** 3000 wide, 2400 deep: top, right, bottom, left. */
const box = () => [
  wall('top', 0, 0, 3000, 0),
  wall('right', 3000, 0, 3000, 2400),
  wall('bottom', 3000, 2400, 0, 2400),
  wall('left', 0, 2400, 0, 0),
];

const apply = (shapes: FloorMapShape[], moves: Map<string, LineCoordinates>) =>
  shapes.map((s) => (moves.has(s.id) ? { ...s, coordinates: moves.get(s.id)! } : s));

const mm = (shapes: FloorMapShape[], id: string) => {
  const c = shapes.find((s) => s.id === id)!.coordinates as LineCoordinates;
  return [c.x1, c.y1, c.x2, c.y2].map((v) => Math.round(v / PX_PER_MM));
};

test('dragging the top wall up stretches the side walls, corners stay shut', () => {
  const shapes = box();
  const moved = apply(shapes, stretchMove(shapes, new Set(['top']), 0, -500 * PX_PER_MM));
  assert.deepEqual(mm(moved, 'top'), [0, -500, 3000, -500]);
  assert.deepEqual(mm(moved, 'right'), [3000, -500, 3000, 2400]);
  assert.deepEqual(mm(moved, 'left'), [0, 2400, 0, -500]);
  assert.deepEqual(mm(moved, 'bottom'), [3000, 2400, 0, 2400]);
});

test('a joined wall only slides across itself', () => {
  const d = constrainWallDrag(box(), ['top'], 300 * PX_PER_MM, -500 * PX_PER_MM);
  assert.equal(Math.round(d.dx / PX_PER_MM), 0);
  assert.equal(Math.round(d.dy / PX_PER_MM), -500);
});

test('a loose wall moves freely', () => {
  const d = constrainWallDrag([wall('w', 0, 0, 1000, 0)], ['w'], 30, 40);
  assert.deepEqual(d, { dx: 30, dy: 40 });
});

test('typing 2100 on the top wall keeps the room a rectangle', () => {
  const shapes = box();
  const moved = apply(shapes, setWallLength(shapes, 'top', 2100)!);
  assert.deepEqual(mm(moved, 'top'), [0, 0, 2100, 0]);
  assert.deepEqual(mm(moved, 'right'), [2100, 0, 2100, 2400]);
  assert.deepEqual(mm(moved, 'bottom'), [2100, 2400, 0, 2400]);
  assert.deepEqual(mm(moved, 'left'), [0, 2400, 0, 0]);
});

test('a straight continuation gives way instead of being pushed', () => {
  const shapes = [wall('l', 0, 2000, 0, 0), wall('a', 0, 0, 2000, 0), wall('b', 2000, 0, 5000, 0)];
  const moved = apply(shapes, setWallLength(shapes, 'a', 1500)!);
  assert.deepEqual(mm(moved, 'a'), [0, 0, 1500, 0]);
  assert.deepEqual(mm(moved, 'b'), [1500, 0, 5000, 0]);
  assert.deepEqual(mm(moved, 'l'), [0, 2000, 0, 0]);
});

test('the pushed wall takes its straight continuation along: the room below the corner stays a rectangle', () => {
  // Two rooms stacked: the right side is two walls in one line (0–2400 and 2400–4200), joined at the middle wall.
  const shapes = [
    wall('top', 0, 0, 3000, 0),
    wall('rightHigh', 3000, 0, 3000, 2400),
    wall('rightLow', 3000, 2400, 3000, 4200),
    wall('bottom', 3000, 4200, 0, 4200),
    wall('left', 0, 4200, 0, 0),
    wall('mid', 0, 2400, 3000, 2400),
  ];
  const moved = apply(shapes, setWallLength(shapes, 'top', 3300)!);
  assert.deepEqual(mm(moved, 'rightHigh'), [3300, 0, 3300, 2400]);
  assert.deepEqual(mm(moved, 'rightLow'), [3300, 2400, 3300, 4200], 'not sheared into a slant');
  assert.deepEqual(mm(moved, 'bottom'), [3300, 4200, 0, 4200]);
  assert.deepEqual(mm(moved, 'mid'), [0, 2400, 3300, 2400]);
});

test('a partition standing on two walls as a T only slides across itself: the rooms either side never run together', () => {
  // Blind review våg 5: dragging the kitchen/bathroom partition pulled its ends off the walls it
  // stands on, the kitchen took the bathroom's floor and "Ta bort Badrum?" came up.
  const shapes = [wall('top', 0, 0, 6000, 0), wall('bottom', 0, 2000, 6000, 2000), wall('partition', 4000, 0, 4000, 2000)];
  assert.deepEqual(constrainWallDrag(shapes, ['partition'], -300, 120), { dx: -300, dy: 0 });
});

test('a wall dragged across itself takes its straight continuation along, nothing goes askew', () => {
  // The demo's living-room right wall in two pieces (våg 4): dragging the upper piece tipped the lower one.
  const shapes = [
    wall('upper', 0, 0, 0, 3000),
    wall('lower', 0, 3000, 0, 4000),
    wall('tee', 0, 3000, 2000, 3000),
    wall('top', -3000, 0, 0, 0),
    wall('bottom', 0, 4000, -3000, 4000),
  ];
  const ids = wallsDragged(shapes, ['upper']);
  assert.deepEqual([...ids].sort(), ['lower', 'upper']);
  const out = apply(shapes, stretchMove(shapes, ids, 30, 0));
  for (const s of out) {
    const [x1, y1, x2, y2] = mm(out, s.id);
    assert.ok(x1 === x2 || y1 === y2, `${s.id} stays square: ${[x1, y1, x2, y2]}`);
  }
  assert.deepEqual(mm(out, 'lower'), [300, 3000, 300, 4000]);
  assert.deepEqual(mm(out, 'tee'), [300, 3000, 2000, 3000]);
});

// Two rooms side by side: the partition stands on the top and the bottom wall between their ends.
const twoRooms = () => [...box(), wall('partition', 1500, 0, 1500, 2400)];

test('a typed length on a partition moves the wall it stands on, never through it', () => {
  const shapes = twoRooms();
  const moved = apply(shapes, setWallLength(shapes, 'partition', 3000)!);
  assert.deepEqual(mm(moved, 'partition'), [1500, 0, 1500, 3000]);
  assert.deepEqual(mm(moved, 'bottom'), [3000, 3000, 0, 3000]);
  assert.deepEqual(mm(moved, 'left'), [0, 3000, 0, 0]);
  assert.deepEqual(mm(moved, 'right'), [3000, 0, 3000, 3000]);
  assert.deepEqual(mm(moved, 'top'), [0, 0, 3000, 0]);
});

test('with a corner at one end and a wall passing the other, the corner moves', () => {
  // A room on top of a longer wall: its right wall ends on that wall.
  const shapes = [wall('long', 0, 2400, 6000, 2400), wall('up', 0, 2400, 0, 0), wall('roof', 0, 0, 3000, 0), wall('down', 3000, 0, 3000, 2400)];
  const moved = apply(shapes, setWallLength(shapes, 'down', 3000)!);
  assert.deepEqual(mm(moved, 'long'), [0, 2400, 6000, 2400]);
  assert.deepEqual(mm(moved, 'down'), [3000, -600, 3000, 2400]);
  assert.deepEqual(mm(moved, 'roof'), [0, -600, 3000, -600]);
});
