/** Översikt's drawing: the pinned plan, else the one that owns the project's rooms, never whichever came back first. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choosePreviewPlan, type PreviewPlanCandidate } from '@/services/planInheritance';

const plan = (id: string, over: Partial<PreviewPlanCandidate> = {}): PreviewPlanCandidate => ({
  id, pinned: false, linkedRooms: 0, shapes: 28, createdAt: '2026-12-13T00:00:00Z', ...over,
});

test('two copies as big as the original never stand in for the home (Gotlandsgatan 17 dec)', () => {
  const original = plan('original', { linkedRooms: 7 });
  const kitchenA = plan('A', { createdAt: '2026-12-16T00:00:00Z' });
  const kitchenB = plan('B', { createdAt: '2026-12-16T00:01:00Z' });
  for (const order of [[kitchenA, original, kitchenB], [kitchenB, kitchenA, original], [original, kitchenA, kitchenB]]) {
    assert.equal(choosePreviewPlan(order)?.id, 'original');
  }
});

test('a pinned plan is the one shown, also when it is a copy', () => {
  assert.equal(choosePreviewPlan([plan('original', { linkedRooms: 7 }), plan('A', { pinned: true })])?.id, 'A');
});

test('without rooms of its own, the plan with most drawn wins, then the first made', () => {
  assert.equal(choosePreviewPlan([plan('small', { shapes: 4 }), plan('big', { shapes: 30 })])?.id, 'big');
  assert.equal(choosePreviewPlan([plan('later', { createdAt: '2026-12-16T00:00:00Z' }), plan('first', { createdAt: '2026-12-01T00:00:00Z' })])?.id, 'first');
  assert.equal(choosePreviewPlan([]), null);
});
