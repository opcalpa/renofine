/**
 * Renaida's confirm box: values the user changed by hand (2026-11-05).
 * src/services/agent/valueEdit.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyValueEdit } from '../../src/services/agent/valueEdit';

test('a changed progress drops the router status and stays within 0–100', () => {
  const out = applyValueEdit({ type: 'set_progress', taskId: 't', progress: 100, status: 'completed' }, { progress: 80 });
  assert.deepEqual(out, { type: 'set_progress', taskId: 't', progress: 80 });
  assert.equal((applyValueEdit({ type: 'set_progress', taskId: 't', progress: 50 }, { progress: 140 }) as { progress: number }).progress, 100);
});

test('a purchase takes the new amount, and an emptied amount means none', () => {
  const tiles = { type: 'create_purchase' as const, item: 'Klinker', quantity: 10, unit: 'kvm' };
  assert.deepEqual(applyValueEdit(tiles, { quantity: 12 }), { ...tiles, quantity: 12 });
  assert.equal((applyValueEdit(tiles, { quantity: null }) as { quantity?: number }).quantity, undefined);
});

test('an emptied name or note keeps the original text', () => {
  assert.equal((applyValueEdit({ type: 'create_task', title: 'Golvvärme' }, { title: '  ' }) as { title: string }).title, 'Golvvärme');
  assert.equal((applyValueEdit({ type: 'add_note', target: 'project', targetId: 'project', text: 'A' }, { text: 'B' }) as { text: string }).text, 'B');
});

test('zero or negative hours keep the hours Renaida heard', () => {
  assert.equal((applyValueEdit({ type: 'log_time', hours: 3 }, { hours: 0 }) as { hours: number }).hours, 3);
  assert.equal((applyValueEdit({ type: 'log_time', hours: 3 }, { hours: 4.5 }) as { hours: number }).hours, 4.5);
});
