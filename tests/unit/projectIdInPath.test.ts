/**
 * Renaida acts on the project in the address before ProjectDetail has loaded
 * it (card renaida-project-race-2026-11-04).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectIdInPath } from '@/services/agent/projectIdInPath';

test('reads the project on a project page', () => {
  assert.equal(projectIdInPath('/projects/abc-123'), 'abc-123');
  assert.equal(projectIdInPath('/projects/abc-123/'), 'abc-123');
});

test('is null outside a project page', () => {
  assert.equal(projectIdInPath('/start'), null);
  assert.equal(projectIdInPath('/projects'), null);
  assert.equal(projectIdInPath('/projects/'), null);
});
