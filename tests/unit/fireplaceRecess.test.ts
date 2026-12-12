/**
 * Spisen sitter i väggen (dom 12 dec § 1.2–1.4, S2): a straight fireplace goes 300 mm out into the room by default, and
 * its firebox goes on into the wall behind it, leaving 50 mm of the wall. The hole is derived from where the
 * fireplace stands, never stored, so it follows the fireplace and goes with it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { fireplaceRecess } from '@/components/floormap/editor/objects/fireplaceRecess';
import { fireboxDepthMM, fireboxIntoWallMM, fireboxOutline } from '@/components/floormap/objectLibrary/grammar/buildingRules';
import { fireplaceForm } from '@/components/floormap/3d/utils/fireplaceForm';
import { buildWallRenderData, fireplaceNiches } from '@/components/floormap/3d/utils/sceneModel';
import { resolveSceneObject } from '@/components/floormap/3d/utils/sceneObjects';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import { parseFireplaceLook } from '@/components/floormap/objectLibrary/grammar/buildingRules';

const U = useFloorMapStore.getState().scaleSettings.pixelsPerMm || 0.1;
const look = parseFireplaceLook(undefined);

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 150, unit = U): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1: x1 * unit, y1: y1 * unit, x2: x2 * unit, y2: y2 * unit }, thicknessMM, heightMM: 2400 }) as unknown as FloorMapShape;

function fireplace(xMM: number, yMM: number, rotation = 0, extra: Record<string, unknown> = {}, defId = 'structure_fireplace'): FloorMapShape {
  const c = { x: xMM * U, y: yMM * U };
  return {
    id: 'fp',
    type: 'freehand',
    name: '',
    coordinates: { points: [c, { x: c.x + 1, y: c.y + 1 }] },
    rotation,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: c.x, placementY: c.y, ...extra },
  } as unknown as FloorMapShape;
}

// A 150 wall along x, its centre line at y = 0: the room's face at y = 75. A 300 deep fireplace's middle is 225 out.
const walls = [wall('w', 0, 0, 4000, 0)];

test('en rak spis går 300 mm ut i rummet som förval (i dag 600)', () => {
  assert.equal(getUnifiedObjectById('structure_fireplace')!.dimensions.depth, 300);
});

test('eldstaden: först stommens djup, sedan in i väggen, 50 mm vägg står kvar, högst 400 mm', () => {
  assert.equal(fireboxDepthMM(300, 150), 400);
  assert.equal(fireboxIntoWallMM(300, 150), 100);
  // A 100 innervägg: shallower, no warning.
  assert.equal(fireboxIntoWallMM(300, 100), 50);
  // Deep enough to hold it all: the wall is left alone.
  assert.equal(fireboxIntoWallMM(600, 150), 0);
  // Standing free: in the breast, as before.
  assert.equal(fireboxDepthMM(600), 330);
  assert.equal(fireboxIntoWallMM(300), 0);
  // 50 out: the firebox is almost all in the wall.
  assert.equal(fireboxIntoWallMM(50, 300), 250);
});

test('spisen mot väggen hittar väggen bakom sig och hålet står mitt bakom öppningen', () => {
  const r = fireplaceRecess(fireplace(2000, 225), [...walls], U)!;
  assert.ok(r);
  assert.equal(r.wallId, 'w');
  assert.equal(r.wallBehindMM, 150);
  assert.equal(r.intoWallMM, 100);
  assert.equal(r.side, 1);
  // 720 wide at the opening, 432 at the back 400 in: 504 where it passes the wall's face.
  assert.ok(Math.abs(r.fromMM - 1748) < 1 && Math.abs(r.toMM - 2252) < 1, `${r.fromMM}–${r.toMM}`);
});

test('på väggens andra sida öppnar hålet åt andra hållet', () => {
  const r = fireplaceRecess(fireplace(2000, -225, 180), walls, U)!;
  assert.equal(r.side, -1);
  assert.equal(r.intoWallMM, 100);
});

test('en spis som inte står mot en vägg, en hörnspis och en vriden spis gör inget hål', () => {
  assert.equal(fireplaceRecess(fireplace(2000, 600), walls, U), null);
  assert.equal(fireplaceRecess(fireplace(2000, 525, 0, {}, 'structure_fireplace_corner'), walls, U), null);
  assert.equal(fireplaceRecess(fireplace(2000, 225, 30), walls, U), null);
});

test('måttet följer: 600 ut rymmer eldstaden, 100 ut går den in i en tjock vägg', () => {
  assert.equal(fireplaceRecess(fireplace(2000, 375, 0, { customDepthMM: 600 }), walls, U)!.intoWallMM, 0);
  const thick = [wall('w', 0, 0, 4000, 0, 300)];
  assert.equal(fireplaceRecess(fireplace(2000, 200, 0, { customDepthMM: 100 }), thick, U)!.intoWallMM, 250);
});

test('i 3D blir stommen två vanger kring eldstaden när den går igenom ryggen', () => {
  const f = fireplaceForm(false, 1200, 300, 1300, look, 150);
  assert.deepEqual(f.firebox, fireboxOutline(false, { w: 1200, d: 300 }, 150));
  assert.ok(f.firebox[2].y < 0);
  assert.equal(f.notched.length, 2);
  for (const jamb of f.notched) for (const p of jamb) assert.ok(p.y >= 0 && p.y <= 300);
  // The logs still lie in the firebox.
  for (const log of f.logs) assert.ok(log.at[1] > f.firebox[2].y && log.at[1] < 300);
});

test('väggen i 3D får hålet som en nisch: 100 djup, 50 vägg kvar bakom, och bara där spisen står', () => {
  // The scene's copies are in mm.
  const mmWalls = [wall('w', 0, 0, 4000, 0, 150, 1)];
  const o = resolveSceneObject(fireplace(2000, 225), U, [...walls, fireplace(2000, 225)])!;
  assert.equal(o.recess?.intoWallMM, 100);
  assert.equal(o.grammarCtx?.wallBehindMM, 150);
  const niches = fireplaceNiches([o], mmWalls);
  assert.equal(niches.length, 1);
  assert.deepEqual(niches[0].niche, { depthMM: 100, side: 1 });
  assert.ok(niches[0].bottom > 0 && niches[0].top > niches[0].bottom);
  const data = buildWallRenderData(mmWalls, [], niches).get('w')!;
  const behind = data.pieces.filter((p) => p.thickness !== undefined);
  assert.equal(behind.length, 1);
  assert.equal(behind[0].thickness, 50);
  // A free-standing one makes no niche.
  assert.equal(fireplaceNiches([resolveSceneObject(fireplace(2000, 900), U, [...walls])!], mmWalls).length, 0);
});
