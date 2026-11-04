/**
 * Demot 21 okt: "2 200" was written across the basin. A length steps aside for an object, first to
 * the wall's other side, then along the wall, and is written where it was when nothing is free. A
 * room name still wins outright: the length is left out, as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionLabels, planObjectBoxes } from '@/components/floormap/editor/geometry/dimensionLabels';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const run = { ids: ['w'], a: { x: 0, y: 0 }, b: { x: 220, y: 0 } }; // world units: 1 = 10 mm
const zoom = 10;
const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });

test('with nothing in the way the length sits in the middle, above the line', () => {
  const [d] = dimensionLabels([run], zoom);
  assert.match(d.text, /^2\s200 mm$/);
  assert.equal(d.x, 110);
  assert.ok(d.offsetY > 0);
});

test('an object above the middle sends the length to the wall\'s other side', () => {
  const [above] = dimensionLabels([run], zoom);
  const [d] = dimensionLabels([run], zoom, [], [box(90, -20, 130, -0.2)]);
  assert.equal(d.x, 110);
  assert.ok(d.offsetY < above.offsetY - 1, 'below the line');
});

test('an object on both sides of the middle sends the length along the wall', () => {
  const basin = box(85, -20, 135, 20);
  const [d] = dimensionLabels([run], zoom, [], [basin]);
  assert.notEqual(d.x, 110);
  assert.ok(d.x + d.width / 2 < basin.x0 || d.x - d.width / 2 > basin.x1);
});

test('with no free place the length is still written in the middle', () => {
  const [d] = dimensionLabels([run], zoom, [], [box(-10, -30, 230, 30)]);
  assert.equal(d.x, 110);
});

test('an outlet at the room face never turns the room length into the outside length', () => {
  // Våg 4: a 4 000 kitchen wall read 4 300 once outlets stood at it. The room lies on the front
  // (below), the outside face 4 300 above; the length steps along its own face, never across.
  const wall = { ids: ['w'], a: { x: 0, y: 0 }, b: { x: 400, y: 0 } };
  const faces = () => ({ front: 400, back: 430, halfThickness: 7.5, roomSide: 'front' as const });
  const [before] = dimensionLabels([wall], zoom, [], [], faces);
  assert.match(before.text, /^4\s000 mm$/);
  const outlet = box(before.x - 3, 0.2, before.x + 3, 40); // the room (front) is below the line
  const [d] = dimensionLabels([wall], zoom, [], [outlet], faces);
  assert.match(d.text, /^4\s000 mm$/, 'still the room face');
  assert.equal(d.face, before.face);
  assert.notEqual(d.x, before.x, 'moved along the wall instead');
});

test('a room name in the middle leaves the length out, objects or not', () => {
  assert.equal(dimensionLabels([run], zoom, [box(100, -3, 120, 3)]).length, 0);
});

test('a door swinging in the middle of the wall sends its length aside (Cowork F417, "3 050 mm" under the swing)', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } });
  const wall = { id: 'w', type: 'wall', thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 305, y2: 0 } } as unknown as FloorMapShape;
  const swings = (direction: 'left' | 'right') => {
    const door = { id: 'd', type: 'opening', openingKind: 'door', parentWallId: 'w', positionOnWall: 0.5, openingDirection: direction, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
    return planObjectBoxes([wall, door], null, []);
  };
  const wallRun = { ids: ['w'], a: { x: 0, y: 0 }, b: { x: 305, y: 0 } };
  for (const direction of ['left', 'right'] as const) {
    const boxes = swings(direction);
    assert.equal(boxes.length, 2, 'the gap and the swing');
    const swing = boxes.find((b) => b.y1 - b.y0 > 80)!;
    assert.ok(swing.x1 - swing.x0 > 80 && swing.y1 - swing.y0 > 80, 'the quarter circle, 900 mm each way');
    const [d] = dimensionLabels([wallRun], 1, [], boxes);
    const half = d.width / 2;
    for (const b of boxes) {
      const clear = d.x + half < b.x0 || d.x - half > b.x1 || (d.offsetY > 0 ? b.y0 >= 0 : b.y1 <= 0);
      assert.ok(clear, `${direction}: the length ${d.x} is not written in ${JSON.stringify(b)}`);
    }
  }
});

test('a length is not written across a passage: "2 [door] mm" (blind review 4 nov)', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } });
  const wall = { id: 'w', type: 'wall', thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 400, y2: 0 } } as unknown as FloorMapShape;
  const passage = { id: 'p', type: 'opening', openingKind: 'passage', parentWallId: 'w', positionOnWall: 0.5, metadata: { widthMM: 800 } } as unknown as FloorMapShape;
  const boxes = planObjectBoxes([wall, passage], null, []);
  assert.equal(boxes.length, 1, 'the gap, no swing');
  const [gap] = boxes;
  assert.ok(gap.y0 < -5 && gap.y1 > 5, 'out past both faces');
  const [d] = dimensionLabels([{ ids: ['w'], a: { x: 0, y: 0 }, b: { x: 400, y: 0 } }], 1, [], boxes);
  assert.ok(d.x + d.width / 2 < gap.x0 || d.x - d.width / 2 > gap.x1, `the length ${d.x} stands beside the gap ${JSON.stringify(gap)}`);
});
