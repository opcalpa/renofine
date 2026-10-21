/**
 * The sauna bench has two levels in every view (library-stairs-and-recurring-objects, D):
 * 3D builds the upper bench at the back and the step in front, where the plan's outline
 * line and the wall view's step are.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { benchSolids, heatElevation, heatPlan } from '@/components/floormap/objectLibrary/grammar/heatRules';

test('two blocks: the upper at full height at the back, the step lower in front, together the footprint', () => {
  const [upper, step] = benchSolids({ w: 1800, d: 1100, h: 1000 });
  assert.equal(upper.y, 0);
  assert.equal(upper.h, 1000);
  assert.ok(step.h < upper.h / 2);
  assert.equal(Math.round(upper.d + step.d), 1100);
  assert.equal(step.y, upper.d);
});

test('the plan and the wall view put the step where 3D does', () => {
  const [upper, step] = benchSolids({ w: 1800, d: 1100, h: 1000 });
  const plan = heatPlan({ kind: 'saunaBench' }, { w: 1800, d: 1100 });
  assert.ok(plan.some((p) => p.t === 'poly' && p.line === 'outline' && Math.abs(p.pts[1] - upper.d) < 1e-6));
  const elevation = heatElevation({ kind: 'saunaBench' }, { w: 1800, d: 1000 });
  assert.ok(elevation.some((p) => p.t === 'poly' && p.line === 'outline' && !p.closed && Math.abs(p.pts[1] - (1000 - step.h)) < 1e-6));
});
