/**
 * Loose furniture in 3D as its silhouette (Carl 30 nov): every block stays inside the object's box, so selection and
 * handles keep working on it, and the counts follow the plan's (three seats, two pillows).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureSolids, pillowsFor, seatsFor, type FurnitureSolid } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import type { GrammarSpec } from '@/components/floormap/objectLibrary/grammar/types';

const inside = (blocks: FurnitureSolid[], w: number, d: number, h: number) =>
  blocks.every((b) => b.x >= -0.01 && b.y >= -0.01 && b.z >= -0.01 && b.w > 0 && b.d > 0 && b.h > 0 && b.x + b.w <= w + 0.01 && b.y + b.d <= d + 0.01 && b.z + b.h <= h + 0.01);

const cases: [GrammarSpec, number, number, number][] = [
  [{ kind: 'sofa' }, 2100, 900, 850],
  [{ kind: 'sofa', seats: 1 }, 850, 850, 800],
  [{ kind: 'table' }, 1400, 900, 740],
  [{ kind: 'table' }, 1100, 600, 450],
  [{ kind: 'chair' }, 450, 450, 850],
  [{ kind: 'bed' }, 1600, 2000, 550],
  [{ kind: 'bed' }, 900, 2000, 550],
];

test('every block of every figure stays inside its box', () => {
  for (const [spec, w, d, h] of cases) {
    const blocks = furnitureSolids(spec, { w, d, h });
    assert.ok(blocks && blocks.length >= 4, `${spec.kind} has a figure`);
    assert.ok(inside(blocks!, w, d, h), `${spec.kind} ${w}×${d}×${h} inside`);
  }
});

test('a table is a top on four legs, the floor seen under it', () => {
  const blocks = furnitureSolids({ kind: 'table' }, { w: 1400, d: 900, h: 740 })!;
  const top = blocks.filter((b) => b.z > 600);
  const legs = blocks.filter((b) => b.z === 0);
  assert.equal(top.length, 1);
  assert.equal(legs.length, 4);
  assert.ok(legs.every((l) => l.w * l.d < 1400 * 900 * 0.01));
});

test('a sofa has the plan’s seats as cushions, the bed the plan’s pillows', () => {
  const sofa = furnitureSolids({ kind: 'sofa' }, { w: 2100, d: 900, h: 850 })!;
  const seatZ = 850 * 0.32;
  assert.equal(sofa.filter((b) => Math.abs(b.z - seatZ) < 0.01).length, seatsFor(2100));
  const bed = furnitureSolids({ kind: 'bed' }, { w: 1600, d: 2000, h: 550 })!;
  assert.equal(bed.filter((b) => Math.abs(b.z - 550 * 0.82) < 0.01).length, pillowsFor(1600));
});

test('what has no figure stays a box', () => {
  assert.equal(furnitureSolids({ kind: 'wardrobe' }, { w: 1000, d: 600, h: 2000 }), null);
  assert.equal(furnitureSolids({ kind: 'cabinet' }, { w: 600, d: 600, h: 720 }), null);
});
