import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fireplaceForm, notchOutline } from '@/components/floormap/3d/utils/fireplaceForm';
import { buildingElevation, buildingOutline, fireboxOutline, fireplaceShelfOutline, hearthAreaM2, hearthFrontAt, hearthGripAt, hearthOutline, fireplaceOpening, parseFireplaceLook } from '@/components/floormap/objectLibrary/grammar/buildingRules';

const look = parseFireplaceLook(undefined);
const area = (pts: { x: number; y: number }[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};

describe('the fireplace in 3D as its parts (dom 12 dec, S1)', () => {
  it('defaults to plaster with a stone shelf, and keeps what is stored', () => {
    assert.deepEqual(parseFireplaceLook(undefined), { surface: 'plaster', shelf: 'stone', front: 'cut' });
    assert.deepEqual(parseFireplaceLook({ surface: 'brick', shelf: 'wood', front: 'square' }), { surface: 'brick', shelf: 'wood', front: 'square' });
    assert.deepEqual(parseFireplaceLook({ surface: 'gold', front: 'round' }), { surface: 'plaster', shelf: 'stone', front: 'cut' });
  });

  for (const corner of [false, true]) {
    const [w, d, h] = corner ? [900, 900, 1300] : [1200, 600, 1300];
    it(`cuts the plan's own firebox out of the breast (${corner ? 'corner' : 'straight'})`, () => {
      const f = fireplaceForm(corner, w, d, h, look);
      assert.deepEqual(f.firebox, fireboxOutline(corner, { w, d }));
      assert.equal(f.notched.length, 1);
      assert.equal(f.notched[0].length, f.outline.length + 4);
      assert.ok(Math.abs(area(f.notched[0]) - (area(f.outline) - area(f.firebox))) < 1);
    });

    it(`opens where the wall view draws it, under the shelf (${corner ? 'corner' : 'straight'})`, () => {
      const f = fireplaceForm(corner, w, d, h, look);
      const open = fireplaceOpening(h);
      assert.deepEqual([f.openBottom, f.openTop], [open.bottom, open.top]);
      assert.equal(f.bodyMM, h - 40);
      assert.notEqual(f.shelf, null);
      assert.equal(fireplaceForm(corner, w, d, h, { ...look, shelf: 'none' }).bodyMM, h);
    });

    it(`lays the logs inside the firebox (${corner ? 'corner' : 'straight'})`, () => {
      const f = fireplaceForm(corner, w, d, h, look);
      const xs = f.firebox.map((p) => p.x), ys = f.firebox.map((p) => p.y);
      for (const log of f.logs) {
        assert.ok(log.at[0] > Math.min(...xs));
        assert.ok(log.at[0] < Math.max(...xs));
        assert.ok(log.at[1] > Math.min(...ys));
        assert.ok(log.at[1] < Math.max(...ys));
        assert.ok(log.at[2] + log.radius < f.openTop);
      }
    });
  }

  it('leaves an outline alone when the firebox is on none of its edges', () => {
    const sq = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    assert.deepEqual(notchOutline(sq, [{ x: 3, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 2 }, { x: 3, y: 2 }]), sq);
  });

  it('puts the shelf on top in the wall view, as in 3D, and leaves it off for none', () => {
    const top = (prims: ReturnType<typeof buildingElevation>) => prims.filter((p) => p.t === 'rect' && p.y === 0 && p.x < 0);
    assert.equal(top(buildingElevation({ kind: 'fireplace' }, { w: 1200, d: 1300 }, undefined, look)).length, 1);
    assert.equal(top(buildingElevation({ kind: 'fireplace' }, { w: 1200, d: 1300 }, undefined, { ...look, shelf: 'none' })).length, 0);
  });
});

describe('a corner fireplace with Front Rak hörna (dom 12 dec § 1b, Carl 12 dec)', () => {
  const [w, d, h] = [900, 900, 1300];
  const f = fireplaceForm('square', w, d, h, { ...look, front: 'square' });

  it('is a square block, no face cut across the corner', () => {
    assert.deepEqual(buildingOutline({ kind: 'fireplace', corner: true, square: true }, { w, d }), [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }]);
    assert.equal(area(f.outline), w * d);
    for (const p of f.outline) assert.ok([0, w].includes(p.x) && [0, d].includes(p.y));
  });

  it('opens round its outer corner: the firebox is a box open to the front and the side', () => {
    const [frontEnd, corner, sideEnd, inner] = f.firebox;
    assert.deepEqual(corner, { x: w, y: d });
    assert.equal(frontEnd.y, d);
    assert.equal(sideEnd.x, w);
    assert.deepEqual(inner, { x: frontEnd.x, y: sideEnd.y });
    assert.ok(Math.abs(area(f.notched[0]) - (area(f.outline) - area(f.firebox))) < 1);
  });

  it('has no edge down the open corner between sill and lintel, and logs inside the box', () => {
    const atCorner = f.ink.filter(([a, b]) => a[0] === w && b[0] === w && a[1] === d && b[1] === d);
    for (const [a, b] of atCorner) assert.ok(Math.max(a[2], b[2]) <= f.openBottom || Math.min(a[2], b[2]) >= f.openTop);
    const [frontEnd, , sideEnd] = f.firebox;
    for (const log of f.logs) assert.ok(log.at[0] > frontEnd.x && log.at[0] < w && log.at[1] > sideEnd.y && log.at[1] < d);
  });

  it('has a square shelf and golvskydd, and the grip reads back the reach', () => {
    assert.deepEqual(fireplaceShelfOutline('square', { w, d })[2], { x: w + 30, y: d + 30 });
    for (const round of [false, true]) {
      const hearth = { material: 'brick' as const, frontMM: 250, raisedMM: 65, round };
      assert.ok(hearthOutline('square', { w, d }, hearth).every((p) => p.x >= 0 && p.y >= 0));
      assert.ok(Math.abs(hearthFrontAt('square', { w, d }, hearth, hearthGripAt('square', { w, d }, hearth)) - 250) < 1);
      const band = (w + 250) * (d + 250) - w * d;
      const got = hearthAreaM2('square', { w, d }, hearth) * 1e6;
      assert.ok(round ? got < band && got > band - 250 * 250 : Math.abs(got - band) < 1);
    }
  });

  it('draws the opening at the free edge in the wall view, square', () => {
    const prims = buildingElevation({ kind: 'fireplace', corner: true, square: true }, { w, d: h }, undefined, { ...look, front: 'square' });
    const open = prims.find((p) => p.t === 'rect' && p.fill === 'paper') as { x: number; w: number; r?: number };
    assert.equal(open.x + open.w, w);
    assert.equal(open.r, 0);
  });
});
