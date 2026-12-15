/**
 * A drawing opened through someone's plan link is not one of "my projects" (granskning 15 dec): redeem_plan_link
 * gives a signed-in visitor a lasting share row with plan_link_id set, and the project lists read every share.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planLinkOnly } from '@/lib/myProjects';

test('a project reached only through a plan link is left out; one with a member share as well is not', () => {
  const out = planLinkOnly([
    { project_id: 'stranger', plan_link_id: 'link-1' },
    { project_id: 'team', plan_link_id: null },
    { project_id: 'both', plan_link_id: 'link-2' },
    { project_id: 'both', plan_link_id: null },
  ]);
  assert.deepEqual([...out], ['stranger']);
  assert.equal(planLinkOnly([]).size, 0);
});
