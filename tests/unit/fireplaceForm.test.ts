import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fireplaceForm, notchOutline } from '@/components/floormap/3d/utils/fireplaceForm';
import { buildingElevation, fireboxOutline, fireplaceOpening, parseFireplaceLook } from '@/components/floormap/objectLibrary/grammar/buildingRules';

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
    assert.deepEqual(parseFireplaceLook(undefined), { surface: 'plaster', shelf: 'stone' });
    assert.deepEqual(parseFireplaceLook({ surface: 'brick', shelf: 'wood' }), { surface: 'brick', shelf: 'wood' });
    assert.deepEqual(parseFireplaceLook({ surface: 'gold' }), { surface: 'plaster', shelf: 'stone' });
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
