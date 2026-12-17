/**
 * "Bjud in till projektet" in the planner's share menu (Carl 17 dec): the invited member draws along or only looks,
 * and sees no prices, team or customer view (drawingInviteAccess, personaToAccess.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawingInviteAccess } from '@/components/project/team/invite-wizard/personaToAccess';

test('Får rita opens the planner to draw, Bara titta only to look', () => {
  assert.equal(drawingInviteAccess(true).spacePlanner, 'edit');
  assert.equal(drawingInviteAccess(false).spacePlanner, 'view');
});

test('neither choice opens money, the team or the customer view', () => {
  for (const access of [drawingInviteAccess(true), drawingInviteAccess(false)]) {
    assert.equal(access.budget, 'none');
    assert.equal(access.purchases, 'none');
    assert.equal(access.teams, 'none');
    assert.equal(access.customerView, 'none');
  }
});
