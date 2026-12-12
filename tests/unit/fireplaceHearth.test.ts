/**
 * The open fireplace in a corner, with its golvskydd (dom 7 dec, Carl's fireplace at Furusundsgatan): an inside
 * corner is found between two walls and between a wall and a chimney breast, a fireplace there takes the corner
 * form with its back and left side on the two faces, and the golvskydd reaches its set distance out.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { hearthAreaM2, hearthFrontAt, hearthGripAt, hearthOutline, parseHearth } from '@/components/floormap/objectLibrary/grammar/buildingRules';
import { planPrims, elevationPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { cornerFit, fireplaceFormAt, insideCorners } from '@/components/floormap/editor/objects/cornerFit';
import { fireplaceFormUpdates, hearthArea, hearthFrontFromWorld, hearthGripLocal, hearthWithMaterial } from '@/components/floormap/editor/objects/hearth';

const U = useFloorMapStore.getState().scaleSettings.pixelsPerMm || 0.1;

const room = (id: string, pts: [number, number][]): FloorMapShape =>
  ({ id, type: 'room', name: 'Vardagsrum', coordinates: { points: pts.map(([x, y]) => ({ x: x * U, y: y * U })) } }) as unknown as FloorMapShape;

function obj(id: string, defId: string, xMM: number, yMM: number, rotation = 0, extra: Record<string, unknown> = {}): FloorMapShape {
  const c = { x: xMM * U, y: yMM * U };
  return {
    id,
    type: 'freehand',
    name: '',
    coordinates: { points: [c, { x: c.x + 1, y: c.y + 1 }] },
    rotation,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: c.x, placementY: c.y, ...extra },
  } as unknown as FloorMapShape;
}

const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

test('golvskyddet: tegel ligger en sten upp, förvalt 250 mm ut; inget material = inget skydd', () => {
  assert.equal(parseHearth(undefined), undefined);
  assert.equal(parseHearth({ material: 'wood' }), undefined);
  assert.deepEqual(parseHearth({ material: 'brick' }), { material: 'brick', frontMM: 250, raisedMM: 65, round: false });
  assert.equal(parseHearth({ material: 'steel' })!.raisedMM, 0);
});

test('en rak spis: golvskyddet går ut framför och 100 mm förbi sidorna', () => {
  const h = { material: 'brick' as const, frontMM: 250, raisedMM: 65, round: false };
  const pts = hearthOutline(false, { w: 1200, d: 600 }, h);
  assert.deepEqual(pts, [{ x: -100, y: 600 }, { x: 1300, y: 600 }, { x: 1300, y: 850 }, { x: -100, y: 850 }]);
  assert.ok(near(hearthAreaM2(false, { w: 1200, d: 600 }, h), 1.4 * 0.25, 0.001));
  // Rundad: mindre än det raka, och aldrig bakom spisens front.
  const round = hearthOutline(false, { w: 1200, d: 600 }, { ...h, round: true });
  assert.ok(round.every((p) => p.y >= 600 - 1e-6));
  assert.ok(hearthAreaM2(false, { w: 1200, d: 600 }, { ...h, round: true }) < 1.4 * 0.25);
});

test('en hörnspis: golvskyddet följer de tre fronterna från vägg till vägg och ligger utanför spisen', () => {
  const h = { material: 'brick' as const, frontMM: 250, raisedMM: 65, round: false };
  for (const round of [false, true]) {
    const pts = hearthOutline(true, { w: 900, d: 900 }, { ...h, round });
    assert.ok(pts.some((p) => near(p.y, 0) && near(p.x, 1150)), `${round}: reaches the back wall 250 out`);
    assert.ok(pts.some((p) => near(p.x, 0) && near(p.y, 1150)), `${round}: reaches the side wall 250 out`);
    const a = hearthAreaM2(true, { w: 900, d: 900 }, { ...h, round });
    assert.ok(a > 0.3 && a < 1.2, `${round}: area ${a}`);
  }
});

test('planen ritar golvskyddet med fogar när det är tegel; väggvyn ett band när det ligger upp', () => {
  const spec = { kind: 'fireplace' } as const;
  const none = planPrims(spec, { w: 1200, d: 600 }, { bottomMM: 0 }).length;
  const brick = planPrims(spec, { w: 1200, d: 600 }, { bottomMM: 0, hearth: { material: 'brick', frontMM: 250, raisedMM: 65, round: false } }).length;
  const steel = planPrims(spec, { w: 1200, d: 600 }, { bottomMM: 0, hearth: { material: 'steel', frontMM: 250, raisedMM: 0, round: false } }).length;
  assert.equal(steel, none + 1);
  assert.ok(brick > steel);
  const flat = elevationPrims(spec, { w: 1200, d: 1300 }, { bottomMM: 0, hearth: { material: 'steel', frontMM: 250, raisedMM: 0, round: false } }).length;
  const raised = elevationPrims(spec, { w: 1200, d: 1300 }, { bottomMM: 0, hearth: { material: 'brick', frontMM: 250, raisedMM: 65, round: false } }).length;
  assert.equal(raised, flat + 1);
});

test('Mängder: golvskyddets yta på spisen, och inget utan', () => {
  const f = obj('f', 'structure_fireplace', 0, 0);
  assert.equal(hearthArea(f), 0);
  const g = { ...f, metadata: hearthWithMaterial(f, 'brick') } as FloorMapShape;
  assert.ok(near(hearthArea(g), 1.4 * 0.25, 0.001));
});

test('formen: en rak spis blir hörnspis med hörnspisens mått, och golvskyddet följer med', () => {
  const f = obj('f', 'structure_fireplace', 0, 0, 0, { customWidthMM: 800, customDepthMM: 350, hearth: { material: 'brick' } });
  const up = fireplaceFormUpdates(f, true)!;
  assert.equal(up.metadata!.unifiedObjectId, 'structure_fireplace_corner');
  assert.equal(up.metadata!.customWidthMM, 900);
  assert.equal(up.metadata!.customDepthMM, 900);
  assert.deepEqual(up.metadata!.hearth, { material: 'brick' });
  assert.equal(fireplaceFormUpdates({ ...f, metadata: up.metadata } as FloorMapShape, true), null);
});

// Ett rum 4 × 3 m med en skorstensstock 600 × 600 mot norra väggen, 1 m in från väster.
const living = room('r', [[0, 0], [4000, 0], [4000, 3000], [0, 3000]]);
const breast = obj('b', 'structure_chimney', 1300, 300);

test('hörnen: rummets fyra, och två där stocken står mot väggen', () => {
  assert.equal(insideCorners([living], null).length, 4);
  const corners = insideCorners([living, breast], null);
  assert.equal(corners.length, 6);
  const at = corners.map((c) => [Math.round(c.at.x / U), Math.round(c.at.y / U)].join(','));
  assert.ok(at.includes('1000,0') && at.includes('1600,0'), at.join(' '));
});

test('en spis som släpps nära hörnet vid stocken blir hörnspis med rygg och vänstersida mot väggarna', () => {
  const f = obj('f', 'structure_fireplace', 600 , 500, 0);
  const shapes = [living, breast, f];
  const fit = cornerFit(f, { x: 600 * U, y: 500 * U }, shapes, null)!;
  assert.ok(fit, 'caught');
  assert.equal(fit.form, 'corner');
  // Hörnet vid (1000, 0): spisen 900 × 900 mellan väggen och stockens västra sida.
  assert.ok(near(fit.center.x / U, 550) && near(fit.center.y / U, 450), `${fit.center.x / U},${fit.center.y / U}`);
  // Its local x (along the back) runs west, away from the corner, with the room south: a turn of 180°... or the
  // back is on the breast's side. Either way its left side (x = 0) is at the corner.
  const r = (fit.rotation * Math.PI) / 180;
  const left = { x: fit.center.x / U + (-450 * Math.cos(r) + 450 * Math.sin(r)), y: fit.center.y / U + (-450 * Math.sin(r) - 450 * Math.cos(r)) };
  assert.ok(near(left.x, 1000) && near(left.y, 0), `the corner of the outline at the corner: ${left.x},${left.y}`);
  assert.equal(fireplaceFormAt(f, { x: 600 * U, y: 500 * U }, shapes, null), 'corner');
  assert.equal(fireplaceFormAt(f, { x: 2000 * U, y: 1500 * U }, shapes, null), 'straight');
});

test('en vanlig sak i hörnet står kant i kant mot båda väggarna, i den vridning den nästan hade', () => {
  // Ryggen mot norra väggen (vriden 0°), dragen mot nordöstra hörnet.
  const sofa = obj('s', 'furniture_sofa_3', 2900, 600, 0);
  const fit = cornerFit(sofa, { x: 2900 * U, y: 600 * U }, [living, sofa], null, 800);
  assert.ok(fit);
  assert.equal(fit!.form, undefined);
  assert.ok(near(fit!.center.x / U, 2950) && near(fit!.center.y / U, 450), `${fit!.center.x / U},${fit!.center.y / U}`);
  assert.equal(Math.round(fit!.rotation) % 360, 0);
});

test('golvskyddets handtag: står mitt på framkanten, och draget dit ger samma mått tillbaka', () => {
  for (const corner of [false, true]) {
    for (const round of [false, true]) {
      const h = { material: 'brick' as const, frontMM: 250, raisedMM: 65, round };
      const dims = corner ? { w: 900, d: 900 } : { w: 1200, d: 600 };
      const g = hearthGripAt(corner, dims, h);
      assert.ok(near(hearthFrontAt(corner, dims, h, g), 250), `${corner}/${round}`);
      // Dragged further out, the golvskydd follows; dragged into the fireplace, it stops at 0.
      const out = hearthGripAt(corner, dims, { ...h, frontMM: 400 });
      assert.ok(near(hearthFrontAt(corner, dims, h, out), 400), `${corner}/${round} out`);
      assert.equal(hearthFrontAt(corner, dims, h, { x: 0, y: 0 }), 0);
    }
  }
});

test('golvskyddets handtag i världen: en vriden spis, 10 mm steg', () => {
  const f = obj('f', 'structure_fireplace', 2000, 1000, 90, { hearth: { material: 'steel' }, customDepthMM: 600 });
  const g = hearthGripLocal(f)!;
  // Turned 90°: the front (+y local) points to −x in the plan.
  assert.ok(near(g.x / U, 0) && near(g.y / U, 300 + 250), `${g.x / U},${g.y / U}`);
  assert.equal(hearthFrontFromWorld(f, { x: (2000 - 300 - 333) * U, y: 1000 * U }), 330);
  assert.equal(hearthFrontFromWorld(f, { x: (2000 - 300 - 333) * U, y: 1000 * U }, true), 333);
});

test('a round hearth round a corner fireplace is one band, not a crossed bow-tie (code review 7 dec)', () => {
  const h = { material: 'stone' as const, frontMM: 250, raisedMM: 0, round: true };
  const a = hearthAreaM2(true, { w: 900, d: 900 }, h);
  // Quarter ellipse to 1 150 × 1 150 less the corner fireplace's footprint (900² less the cut corner).
  const cut = 900 * 0.55;
  const expected = (Math.PI * 1150 * 1150) / 4 / 1e6 - (900 * 900 - (cut * cut) / 2) / 1e6;
  assert.ok(Math.abs(a - expected) < 0.02, `${a} vs ${expected}`);
});
