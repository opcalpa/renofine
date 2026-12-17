/**
 * A built-in bookcase opens round what it meets (Carl 17 dec: "flexibel i sig själv, så att den gör en öppning
 * automatiskt ifall man vill placera in ett skrivbord, en tv, eller drar den vertikalt förbi en dörrpost"): read from
 * the plan, a desk in it a board without legs, the placement rule lets the two pass into each other.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { builtinHoles, withBuiltinsAround, DOOR_MARGIN_MM, HOLE_MARGIN_MM } from '@/components/floormap/editor/objects/builtinAround';
import { clearanceOthersWithIds } from '@/components/floormap/editor/objects/objectClearance';
import { wallNeighbours } from '@/components/floormap/editor/objects/objectSnap';
import { objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import { furnitureElevation } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 6000 * K, y2: 0 } } as unknown as FloorMapShape;
const onWall = (id: string, objectId: string, start: number, width: number, depth: number, height: number, bottom = 0) =>
  ({
    id,
    type: 'freehand',
    coordinates: { points: [] },
    wallRelative: { wallId: 'w', distanceFromWallStart: start, perpendicularOffset: 60, width, depth, height, elevationBottom: bottom },
    metadata: { isUnifiedObject: true, unifiedObjectId: objectId, customWidthMM: width, customDepthMM: depth, customHeightMM: height, placementX: (start + width / 2) * K, placementY: (60 + depth / 2) * K, rotation: 0, ...(bottom ? { elevationMM: bottom } : {}) },
  }) as unknown as FloorMapShape;
const bookcase = onWall('b', 'builtin_bookcase', 500, 4000, 350, 2480);
const desk = onWall('d', 'furniture_desk', 2000, 1200, 600, 740);
const tv = onWall('t', 'furniture_tv', 1000, 1230, 60, 710, 800);
const door = { id: 'o', type: 'opening', parentWallId: 'w', positionOnWall: 0.75, metadata: { widthMM: 900, openingKind: 'door' }, coordinates: {} } as unknown as FloorMapShape;

test('a desk in it: an opening from the floor to over the desk, with air at its sides', () => {
  const { holes, around } = builtinHoles(bookcase, [wall, bookcase, desk]);
  assert.deepEqual(around, ['d']);
  assert.equal(holes.length, 1);
  const h = holes[0];
  assert.equal(h.kind, 'desk');
  assert.equal(h.x0, 1500 - HOLE_MARGIN_MM);
  assert.equal(h.x1, 2700 + HOLE_MARGIN_MM);
  assert.equal(h.z0, 0);
  assert.ok(h.z1 > 740 + 500, `over the desk to ${h.z1}`);
});

test('a TV on it: an opening round the screen only, the boxes go on under and over it', () => {
  const h = builtinHoles(bookcase, [wall, bookcase, tv]).holes[0];
  assert.equal(h.kind, 'tv');
  assert.equal(h.z0, 800 - HOLE_MARGIN_MM);
  assert.equal(h.z1, 1510 + HOLE_MARGIN_MM);
});

test('dragged over a door: a passage with the frame round it, to the floor', () => {
  const h = builtinHoles(bookcase, [wall, door, bookcase]).holes[0];
  assert.equal(h.kind, 'pass');
  assert.equal(h.z0, 0);
  assert.equal(h.x0, 4500 - 450 - DOOR_MARGIN_MM - 500);
  assert.ok(h.z1 > 2000);
});

test('the plan carries the openings, and the desk in it loses its legs; moved out, both come back', () => {
  const plan = withBuiltinsAround([wall, bookcase, desk]);
  const b = plan.find((s) => s.id === 'b')!;
  assert.equal(objectGrammarContext(b).builtin?.holes?.length, 1);
  const d = plan.find((s) => s.id === 'd')!;
  assert.equal(objectGrammarContext(d).tableBase, 'builtIn');
  assert.equal(furnitureElevation({ kind: 'table' }, { w: 1200, d: 740 }, undefined, false, undefined, 0, undefined, 'builtIn').length, 1, 'only the board');
  // The same list when nothing changed.
  assert.equal(withBuiltinsAround(plan), plan);
  const away = onWall('d', 'furniture_desk', 4700, 1200, 600, 740);
  const after = withBuiltinsAround(plan.map((s) => (s.id === 'd' ? { ...away, metadata: { ...away.metadata, inBuiltin: true } } : s)));
  assert.equal(objectGrammarContext(after.find((s) => s.id === 'b')!).builtin?.holes, undefined);
  assert.equal(after.find((s) => s.id === 'd')!.metadata?.inBuiltin, undefined);
});

test('the placement rule lets a bookcase and what it opens round pass into each other', () => {
  const all = [wall, bookcase, desk, tv];
  assert.ok(!clearanceOthersWithIds(desk, all).some((o) => o.id === 'b'), 'the desk never meets the bookcase');
  assert.ok(clearanceOthersWithIds(onWall('c', 'furniture_desk', 4800, 600, 400, 700), all).some((o) => o.id === 'd'), 'another thing still meets the desk');
  assert.ok(!wallNeighbours('b', bookcase.wallRelative!, all).some((r) => r === desk.wallRelative || r === tv.wallRelative));
});

test('a sofa along another wall, or out in the room, still meets the bookcase (code review 17 dec)', () => {
  const other = { ...wall, id: 'w2', coordinates: { x1: 0, y1: 3000 * K, x2: 6000 * K, y2: 3000 * K } } as unknown as FloorMapShape;
  const across = { ...desk, id: 'x', wallRelative: { ...desk.wallRelative!, wallId: 'w2' } } as FloorMapShape;
  const loose = { ...desk, id: 'l', wallRelative: undefined } as unknown as FloorMapShape;
  const all = [wall, other, bookcase, across, loose];
  assert.ok(clearanceOthersWithIds(across, all).some((o) => o.id === 'b'), 'another wall');
  assert.ok(clearanceOthersWithIds(loose, all).some((o) => o.id === 'b'), 'out in the room');
});
