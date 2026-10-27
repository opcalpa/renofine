/**
 * Importen bevisas genom efterarbetet (Carl 27 okt): two real imported plans from Cowork's round 6
 * (Furusundsgatans Layout.pdf, the broker picture Treor) cleaned the way a person would, by going
 * through Se över ritningen and pressing Rätta on every row that has one. Measured in presses: the
 * plan is clean when no row with Rätta is left, and no room may change on the way more than
 * straightening a wall could (0,3 m² and 3 %). A delivery that makes an import harder to finish
 * turns this red before it ships.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { useFloorMapStore } from '@/components/floormap/store';
import { rowToShape } from '@/components/floormap/utils/shapeRow';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { fixFinding } from '@/components/floormap/editor/review/reviewActions';
import type { FloorMapShape } from '@/components/floormap/types';

/** More presses than this and finishing the import is no longer quicker than drawing (B3: ≈2 min). */
const MAX_PRESSES = 12;

function cleanUp(file: string) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const planId = 'p';
  useFloorMapStore.setState({ shapes: rows.map((r: never) => ({ ...rowToShape(r), planId })), currentPlanId: planId, plans: [] });
  const rooms = () =>
    new Map(
      (useFloorMapStore.getState().shapes as FloorMapShape[])
        .filter((s) => s.type === 'room' && !s.metadata?.detached)
        .map((s) => [s.id, { name: s.name, m2: s.area ?? 0 }])
    );
  const before = rooms();
  const tried = new Set<string>();
  let presses = 0;
  for (let i = 0; i < 40; i++) {
    const next = planReview(useFloorMapStore.getState().shapes, planId).find((f) => f.fix && !tried.has(f.id));
    if (!next) break;
    tried.add(next.id);
    fixFinding(next);
    presses++;
  }
  const after = rooms();
  const moved = [...before].filter(([id, r]) => {
    const now = after.get(id);
    return !now || (Math.abs(now.m2 - r.m2) > 0.3 && Math.abs(now.m2 - r.m2) > 0.03 * r.m2);
  });
  const left = planReview(useFloorMapStore.getState().shapes, planId).filter((f) => f.fix && !tried.has(f.id));
  return { presses, moved: moved.map(([, r]) => `${r.name} ${r.m2}→${after.get([...before].find(([, x]) => x === r)![0])?.m2}`), left: left.map((f) => f.kind) };
}

for (const [name, file] of [
  ['Furusundsgatans Layout.pdf', 'e2e/fixtures/f601-layout-rows.json'],
  ['Treor, mäklarbild', 'e2e/fixtures/cowork6-treor-rows.json'],
] as const) {
  test(`efterarbetet: ${name} städas med Rätta utan att ett rum ändras`, () => {
    const r = cleanUp(file);
    console.log(`EFTERARBETE|${name}|${r.presses} grepp|rum ändrade ${r.moved.length}|kvar ${r.left.length}`);
    assert.deepEqual(r.moved, [], 'no room changes more than a straightened wall');
    assert.deepEqual(r.left, [], 'no row with Rätta left');
    assert.ok(r.presses <= MAX_PRESSES, `${r.presses} presses`);
  });
}
