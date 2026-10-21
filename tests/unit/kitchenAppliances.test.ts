/**
 * Integrated appliances as Jossi draws them (kitchen-integrated-appliances-facit):
 * the hinge decides the handle's side and the dashed swing in plan, a cold
 * appliance comes in standard makes, the microwave takes its slot in a wall
 * cabinet, and the band under an oven in a base unit is a drawer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elevationPrims, planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { coldHeightOf, hingeIsChoice } from '@/components/floormap/objectLibrary/grammar/applianceRules';
import type { GrammarSpec, Prim } from '@/components/floormap/objectLibrary/grammar/types';

const fridge: GrammarSpec = { kind: 'appliance', code: 'fridge', front: 'tall' };
const combi: GrammarSpec = { kind: 'appliance', code: 'fridgeFreezer', front: 'tall' };
const tall: GrammarSpec = { kind: 'cabinet', code: 'tall' };
const base: GrammarSpec = { kind: 'cabinet' };

type Rect = Extract<Prim, { t: 'rect' }>;
/** Handles are the rounded paper bars. */
const handles = (prims: Prim[]) => prims.filter((p): p is Rect => p.t === 'rect' && p.fill === 'paper' && !!p.r);
/** The swing: dashed, in the full ink (as legible as a door's swing in the plan). */
const dashed = (prims: Prim[]) => prims.filter((p) => p.line === 'swing');

test('the handle sits on the side away from the hinge', () => {
  for (const spec of [fridge, tall]) {
    const left = handles(elevationPrims(spec, { w: 600, d: 2000 }, { bottomMM: 0, hinge: 'left' }));
    const right = handles(elevationPrims(spec, { w: 600, d: 2000 }, { bottomMM: 0, hinge: 'right' }));
    assert.ok(left.length && right.length, `${spec.kind}: has handles`);
    assert.ok(left.every((h) => h.x > 300), `${spec.kind}: hinge left → handle right`);
    assert.ok(right.every((h) => h.x < 300), `${spec.kind}: hinge right → handle left`);
  }
});

test('a full-height door swings dashed out into the room in plan, from its hinge', () => {
  const left = dashed(planPrims(fridge, { w: 600, d: 600 }, { bottomMM: 0, heightMM: 1850, hinge: 'left' }));
  const right = dashed(planPrims(fridge, { w: 600, d: 600 }, { bottomMM: 0, heightMM: 1850, hinge: 'right' }));
  assert.equal(left.length, 2, 'leaf + arc');
  const leafX = (ps: Prim[]) => (ps[0].t === 'poly' ? ps[0].pts[0] : NaN);
  assert.equal(leafX(left), 0);
  assert.equal(leafX(right), 600);
  // Out into the room: beyond the front (y > depth).
  const arc = left[1];
  assert.ok(arc.t === 'poly' && Math.max(...arc.pts.filter((_, i) => i % 2 === 1)) > 600);
});

test('a half-height fridge and a base cabinet do not swing in plan', () => {
  assert.equal(dashed(planPrims(fridge, { w: 600, d: 600 }, { bottomMM: 0, heightMM: 850 })).length, 0);
  assert.equal(dashed(planPrims(base, { w: 600, d: 600 }, { bottomMM: 0, heightMM: 870 })).length, 0);
});

test('the hinge is a choice on cold appliances and one-door tall units only', () => {
  assert.ok(hingeIsChoice(fridge, 600, 850, 0));
  assert.ok(hingeIsChoice(tall, 600, 2200, 0));
  assert.ok(!hingeIsChoice(tall, 1200, 2200, 0), 'two doors hang one each side');
  assert.ok(!hingeIsChoice(base, 600, 870, 0));
});

test('standard makes: a typed height reads as the nearest one', () => {
  assert.equal(coldHeightOf(850), 'half');
  assert.equal(coldHeightOf(1860), 'full');
  assert.equal(coldHeightOf(2010), 'tall');
});

test('a fridge-freezer has two doors; integrated it wears the kitchen fronts on a plinth', () => {
  const free = elevationPrims(combi, { w: 600, d: 1850 }, { bottomMM: 0 });
  assert.equal(handles(free).length, 2);
  const built = elevationPrims(combi, { w: 600, d: 1850 }, { bottomMM: 0, integrated: true });
  const doors = built.filter((p): p is Rect => p.t === 'rect' && p.fill === 'tone' && p.line === 'outline');
  assert.equal(doors.length, 2, 'two toned doors');
  assert.ok(built.some((p) => p.t === 'rect' && p.line === 'hair' && p.y > 1650), 'a plinth under them');
});

test('the microwave in a wall cabinet takes its slot; the doors go round it', () => {
  const wall: GrammarSpec = { kind: 'cabinet' };
  const slot = { x: 0, y: 160, w: 600, h: 380 };
  const out = elevationPrims(wall, { w: 600, d: 700 }, { bottomMM: 1400, cutouts: [slot] });
  const fronts = out.filter((p): p is Rect => p.t === 'rect' && p.line === 'outline' && p.fill === 'tone');
  for (const r of fronts) assert.ok(r.y + r.h <= slot.y + 0.01 || r.y >= slot.y + slot.h - 0.01, 'no front over the microwave');
});

test('under the oven in a base unit: a drawer, not a door', () => {
  // 870 unit on a 150 plinth: front 720; the oven 200–795 from the top leaves a 125 band under it.
  const out = elevationPrims(base, { w: 600, d: 870 }, { bottomMM: 0, cutouts: [{ x: 0, y: 0, w: 600, h: 595 }] });
  const bars = handles(out);
  assert.equal(bars.length, 1);
  assert.ok(bars[0].w > bars[0].h, 'the handle lies across: a drawer');
});
