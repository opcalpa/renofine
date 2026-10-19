/**
 * PDF import, walls for the planner: a partition that stops in a crossing
 * wall (a T) is not one jamb of a door. Bridging from it carried the wall on
 * across the corridor below, along the dashes of a wall being torn down, and
 * gave the corridor a door nobody drew (Jossi's rev E, 2026-10-19). Two loose
 * jambs a door apart still close into a wall with an opening. Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inCrossingWall, toPlanWalls } from '@/lib/vectorPlan/planWalls';
import type { WallStrip } from '@/lib/vectorPlan/rooms';

const strip = (x1: number, y1: number, x2: number, y2: number, t = 120) => ({ x1, y1, x2, y2, thicknessMm: t }) as WallStrip;

test('a partition ending in the corridor wall is not bridged across the corridor', () => {
  const walls = [
    strip(0, 1000, 6000, 1000), // the corridor's top wall
    strip(3000, 0, 3000, 945), // partition between two rooms above, stopping at the corridor wall's face: a T
    strip(0, 3000, 6000, 3000), // the corridor's bottom wall
    strip(3000, 2000, 3000, 3000), // a stub up from the bottom wall, loose end 1000 below the top wall
  ];
  const plan = toPlanWalls(walls, [], []);
  assert.equal(plan.openings.length, 0, JSON.stringify(plan.openings));
});

test('two loose jambs a door apart still become one wall with an opening', () => {
  const walls = [strip(0, 1000, 2000, 1000), strip(2900, 1000, 6000, 1000)];
  const plan = toPlanWalls(walls, [], []);
  assert.equal(plan.openings.filter((o) => o.kind === 'passage').length, 1, JSON.stringify(plan.openings));
});

test('an end inside a crossing wall\'s band is a T; a free jamb is not', () => {
  const top = { x1: 0, y1: 1000, x2: 6000, y2: 1000, thicknessMm: 120 };
  const partition = { x1: 3000, y1: 0, x2: 3000, y2: 945, thicknessMm: 120 };
  assert.equal(inCrossingWall([top, partition], partition, { x: 3000, y: 945 }), true);
  const jamb = { x1: 0, y1: 2000, x2: 2000, y2: 2000, thicknessMm: 120 };
  assert.equal(inCrossingWall([top, jamb], jamb, { x: 2000, y: 2000 }), false);
  assert.equal(inCrossingWall([top, partition], partition, { x: 3000, y: 700 }), false, 'well short of the wall: loose');
});
