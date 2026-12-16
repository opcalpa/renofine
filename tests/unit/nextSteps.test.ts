/** The "Bra att göra" row: one source per fact, a button that goes somewhere, and no warnings among the advice. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTEXTUAL_TIPS, findMatchingTips } from '../../src/lib/contextualTips';

const nothingSet = { hasDeadline: false, hasBudget: false, hasTeam: false, hasPendingQuoteRequest: false, completionPct: 0 };

test('a tip never repeats what the reminders say is missing', () => {
  for (const userRole of ['homeowner', 'contractor'] as const)
    for (const projectStatus of ['planning', 'active'])
      for (const taskCount of [0, 5]) {
        const ids = findMatchingTips({ ...nothingSet, userRole, projectStatus, taskCount }).map((x) => x.id);
        assert.deepEqual(ids.filter((id) => /deadline|set_budget|add_tasks/.test(id)), []);
      }
});

test('every next step has a button with a label and a target', () => {
  const steps = CONTEXTUAL_TIPS.filter((x) => x.category === 'nextStep');
  assert.ok(steps.length > 0);
  for (const s of steps) assert.ok(s.actionKey && s.actionTarget, s.id);
});
