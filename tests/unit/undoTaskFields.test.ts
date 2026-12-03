/**
 * Ångra on a Renaida task change (nattsvep): only the fields Renaida wrote come back, and only those still standing
 * as it left them. A rename, a reported progress or a date set since stays.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restorableFields } from '@/services/agent/applyProposals';

test('a field changed since stays; a field still as written goes back', () => {
  const before = { status: 'to_do', progress: 0, title: 'Kakla väggar' };
  const after = { status: 'in_progress', progress: 20 };
  const now = { status: 'in_progress', progress: 50, title: 'Kakla badrummet' };
  assert.deepEqual(restorableFields(after, before, now), { status: 'to_do' });
});

test('a field Renaida did not write is never touched', () => {
  assert.deepEqual(restorableFields({ due_date: '2026-12-10' }, { due_date: null, title: 'A' }, { due_date: '2026-12-10', title: 'B' }), { due_date: null });
});
