/**
 * Nothing stands with its back in a doorway (import-fixture-faces-room, Gotlandsgatan 14 dec: the wc was put against
 * the wall its door is in). The import moves it to the nearest free wall, flush; with none near, "Se över ritningen"
 * asks: Ta bort saken · Ta bort dörren.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostWall } from '@/lib/vectorPlan/fixtureWall';
import type { PlanOpening, PlanWall } from '@/lib/vectorPlan/planWalls';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import type { FloorMapShape } from '@/components/floormap/types';

// Gotlandsgatan's wc as read: 472 × 370, 47 mm off the door wall below it, 243 mm off the left wall.
const wc = { x: 1000, y: 1000, w: 472, h: 370, rotationDeg: 0, layer: '', room: 0, againstWall: true, inner: false, drains: 0, rounded: false, picture: true } as Fixture;
const doorWall: PlanWall = { x1: 0, y1: 1307, x2: 2000, y2: 1307, thicknessMm: 150 }; // horizontal, below
const leftWall: PlanWall = { x1: 471, y1: 2000, x2: 471, y2: 0, thicknessMm: 100 }; // vertical, 529 to the left
const door: PlanOpening = { wallIndex: 0, t: 0.45, widthMm: 700, kind: 'door' };

test('a wc read against the wall its door is in goes to the free wall beside it, flush and turned to it', () => {
  assert.equal(hostWall(wc, [doorWall, leftWall])?.wallIndex, 0, 'without the door it stands against the nearest wall, as before');
  const h = hostWall(wc, [doorWall, leftWall], [door]);
  assert.equal(h?.wallIndex, 1);
  assert.equal(Math.round(h!.rotationDeg), -90);
  // Its back on the left wall's face: 50 mm from the centre line, on the room's side.
  assert.equal(h!.perpendicularOffset, 50);
  assert.equal(h!.depth, 472);
});

test('a window behind it does not move it, and nothing is moved further than 400 mm', () => {
  assert.equal(hostWall(wc, [doorWall, leftWall], [{ ...door, kind: 'window' }])?.wallIndex, 0);
  const far: PlanWall = { ...leftWall, x1: 200, x2: 200 };
  assert.equal(hostWall(wc, [doorWall, far], [door])?.wallIndex, 0, 'no free wall near: it stays, and the review asks');
});

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 3000 * K, y2: 0 } } as unknown as FloorMapShape;
const opening = (kind: FloorMapShape['openingKind']) =>
  ({ id: 'd', type: 'opening', planId: 'p', openingKind: kind, parentWallId: 'w', positionOnWall: 0.5, coordinates: { points: [] }, metadata: { widthMM: 800 } }) as unknown as FloorMapShape;
const thing = (from: number, extra: Partial<FloorMapShape['wallRelative']> = {}) =>
  ({ id: 't', type: 'freehand', planId: 'p', name: 'Toalett', coordinates: { points: [] }, wallRelative: { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, elevationBottom: 0, width: 370, height: 800, depth: 470, ...extra } }) as unknown as FloorMapShape;
const asked = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'objectInDoorway');

test('a wc in front of a door is asked about: Ta bort toalett · Ta bort dörren', () => {
  const [f] = asked([wall, opening('door'), thing(1300)]);
  assert.ok(f);
  assert.equal(f.text.fallback, '{{thing}} står i dörren');
  assert.deepEqual(f.choices!.map((c) => c.fix.remove), [['t'], ['d']]);
  assert.equal(asked([wall, opening('passage'), thing(1300)])[0].text.fallback, '{{thing}} står i öppningen');
});

test('beside the door, over it, a shallow outlet or in front of a window: nothing is asked', () => {
  assert.equal(asked([wall, opening('door'), thing(200)]).length, 0, 'beside');
  assert.equal(asked([wall, opening('door'), thing(1300, { elevationBottom: 2200 })]).length, 0, 'over');
  assert.equal(asked([wall, opening('door'), thing(1300, { depth: 50 })]).length, 0, 'an outlet');
  assert.equal(asked([wall, opening('window'), thing(1300)]).length, 0, 'a window');
});
