/**
 * The placement rule (dom 7 dec): one function says where a moved object ends up, whatever view the hand is in.
 * Rest on what is under it before the clash, and name what it stopped against.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { settleMove, settleTurn, type MoveReach } from '@/components/floormap/editor/objects/settleMove';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const reach: MoveReach = { capture: 15, release: 25, edge: 0.001, alongMm: 1 };

const object = (id: string, def: string, xMM: number, yMM: number, meta: Record<string, unknown> = {}) =>
  ({
    id,
    type: 'freehand',
    coordinates: { points: [] },
    metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation: 0, ...meta },
  }) as unknown as FloorMapShape;

// Carl's run: two base units 80 + 800 and 80 + 820, side by side, 600 deep.
const units = [
  object('u1', 'base_cabinet', 300, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 800 }),
  object('u2', 'base_cabinet', 900, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 820 }),
];
const board = object('b', 'custom_box', 600, 2000, { customWidthMM: 1000, customDepthMM: 600, elevationBottom: 870, elevationHeight: 20 });
const at = (xMM: number, yMM: number) => ({ x: xMM * K, y: yMM * K });

test('a stone board dragged over the base units in the plan lies on the highest, not inside (Carl 6 dec)', () => {
  const s = settleMove({ shape: board, target: at(600, 300), shapes: [...units, board], planId: null, attached: false, free: false, reach });
  assert.equal(s.bottom, 900);
  assert.deepEqual(s.center, at(600, 300));
  assert.equal(s.stoppedBy, undefined);
});

test('a unit pushed into another stops at its face and names it', () => {
  const third = object('u3', 'base_cabinet', 2000, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 800 });
  const s = settleMove({ shape: third, target: at(1300, 300), shapes: [...units, third], planId: null, attached: false, free: false, reach });
  assert.equal(s.stoppedBy, 'u2');
  assert.ok(Math.abs(s.center.x - at(1500, 300).x) < 1e-6, `stops flush at 1 500 mm, got ${s.center.x / K}`);
});

test('Cmd drags freely: no rest, no stop', () => {
  const s = settleMove({ shape: board, target: at(600, 300), shapes: [...units, board], planId: null, attached: false, free: true, reach });
  assert.equal(s.bottom, undefined);
  assert.deepEqual(s.center, at(600, 300));
});

test('a fireplace drawn near an inside corner stands in it as a corner fireplace, and goes straight again away from it (dom 7 dec § 1)', () => {
  const room = { id: 'r', type: 'room', coordinates: { points: [at(0, 0), at(4000, 0), at(4000, 3000), at(0, 3000)] } } as unknown as FloorMapShape;
  const fire = object('f', 'structure_fireplace', 2000, 1500, { customWidthMM: 1200, customDepthMM: 600 });
  const inCorner = settleMove({ shape: fire, target: at(500, 500), shapes: [room, fire], planId: null, attached: false, free: false, reach });
  assert.equal(inCorner.form, 'corner');
  // The corner fireplace's own footprint, 900 × 900, back and side on the walls.
  assert.ok(Math.abs(inCorner.center.x / K - 450) < 1 && Math.abs(inCorner.center.y / K - 450) < 1, `${inCorner.center.x / K},${inCorner.center.y / K}`);
  const away = settleMove({ shape: fire, target: at(2000, 1500), shapes: [room, fire], planId: null, attached: false, free: false, reach });
  assert.equal(away.form, 'straight');
  // Cmd lets go of walls and corners alike.
  const loose = settleMove({ shape: fire, target: at(500, 500), shapes: [room, fire], planId: null, attached: false, free: true, noWall: true, reach });
  assert.notEqual(loose.form, 'corner');
});

// A room's east wall at x = 3 000 mm, 120 thick, running north–south (3D-ronden 8 dec).
const eastWall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 3000 * K, y1: 0, x2: 3000 * K, y2: 4000 * K } } as unknown as FloorMapShape;

test('a sofa dragged far past the wall stops inside it, not out in the next room (3D-ronden 8 dec, a-53–a-55)', () => {
  const sofa = object('s', 'furniture_sofa_3', 1500, 2000, { customWidthMM: 2100, customDepthMM: 900, elevationBottom: 0, elevationHeight: 850, rotation: 90 });
  const s = settleMove({ shape: sofa, target: at(4200, 2000), shapes: [sofa, eastWall], planId: null, attached: false, free: false, reach });
  assert.ok(s.center.x / K <= 3000 - 60 - 450 + 1, `stands inside the wall, centre at ${s.center.x / K}`);
});

test('a board on its end turned against the wall pivots off the wall face, never into it (Elin, b-30, b-36)', () => {
  // A side 300 deep (along x) × 19 (along y) × 2 100 high, its back flush on the wall's inside face (2 940).
  const side = object('b', 'custom_box', 2940 - 150, 2000, { customWidthMM: 300, customDepthMM: 19, elevationBottom: 0, elevationHeight: 2100, boardMount: 'edge' });
  const c = settleTurn(side, 90, [side, eastWall]);
  assert.ok(c.x / K + 19 / 2 <= 2940 + 0.5, `clear of the wall face, its back at ${c.x / K + 9.5}`);
});

test("a turn that puts a sofa's armrest into the table slides it clear (a-48)", () => {
  const sofa = object('s', 'furniture_sofa_3', 1000, 1000, { customWidthMM: 2100, customDepthMM: 900, elevationBottom: 0, elevationHeight: 850 });
  const table = object('t', 'furniture_coffee_table', 1000, 1900, { customWidthMM: 1000, customDepthMM: 600, elevationBottom: 0, elevationHeight: 450 });
  const c = settleTurn(sofa, 90, [sofa, table]);
  // Turned, the sofa is 900 wide and 2 100 deep: it must end clear of the table's box (y 1 600–2 200).
  assert.ok(c.y / K + 1050 <= 1600 + 0.5 || Math.abs(c.x / K - 1000) >= 950 - 0.5, `clear of the table, at ${c.x / K}, ${c.y / K}`);
});

test('a board standing across the wall keeps its turn when dragged to it, and stops at the face (3D-ronden 8 dec, D2, b-35–b-39)', () => {
  // A bookcase side 300 deep along x (toward the wall) × 19 thick along y × 2 100 high: its short end faces the wall.
  const side = object('b', 'custom_box', 2000, 2000, { customWidthMM: 300, customDepthMM: 19, elevationBottom: 0, elevationHeight: 2100, boardMount: 'upright' });
  const s = settleMove({ shape: side, target: at(2900, 2000), shapes: [side, eastWall], planId: null, attached: false, free: false, reach });
  assert.equal(s.rotation, 0, `kept its turn, got ${s.rotation}`);
  assert.equal(s.wallRelative, null);
  assert.ok(s.center.x / K + 150 <= 2940 + 0.5, `never into the wall, its end at ${s.center.x / K + 150}`);
});

test('a board lying along the wall is still caught by it', () => {
  const shelf = object('b', 'custom_box', 2000, 2000, { customWidthMM: 600, customDepthMM: 300, elevationBottom: 0, elevationHeight: 19, rotation: 90 });
  const s = settleMove({ shape: shelf, target: at(2800, 2000), shapes: [shelf, eastWall], planId: null, attached: false, free: false, reach });
  assert.ok(s.wallRelative, 'on the wall');
});
