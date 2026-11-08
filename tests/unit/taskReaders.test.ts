/** The job card says who reads before you write (beslut-fable-2026-11-08-hantverkaren-hor § 3). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskReadersOf } from '@/components/comments/taskReaders';

const now = new Date('2026-11-08T12:00:00Z');

test('a link carrying the job reads it; a revoked, expired or other-job link does not', () => {
  const r = taskReadersOf('t1', [
    { worker_name: 'Jonas', assigned_task_ids: ['t1'], revoked_at: null, expires_at: '2026-12-01T00:00:00Z' },
    { worker_name: 'Piotr', assigned_task_ids: ['t2'], revoked_at: null, expires_at: null },
    { worker_name: 'Ilja', assigned_task_ids: ['t1'], revoked_at: '2026-11-01T00:00:00Z', expires_at: null },
    { worker_name: 'Marek', assigned_task_ids: ['t1'], revoked_at: null, expires_at: '2026-11-01T00:00:00Z' },
  ], [], now);
  assert.deepEqual(r, { workers: ['Jonas'], shared: [], hasClient: false });
});

test('the client counts once as the client; a co-owner is the firm; no Arbeten, no reader', () => {
  const r = taskReadersOf('t1', [], [
    { role_type: 'client', tasks_access: 'view', name: 'Anna' },
    { role_type: 'client', tasks_access: 'view', name: 'Erik' },
    { role_type: 'co_owner', tasks_access: 'edit', name: 'Lisa' },
    { role_type: 'subcontractor', tasks_access: 'view', name: 'Elfirman' },
    { role_type: 'viewer', tasks_access: 'none', name: 'Moster' },
  ], now);
  assert.deepEqual(r, { workers: [], shared: ['Elfirman'], hasClient: true });
});
