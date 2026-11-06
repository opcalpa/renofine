/**
 * On a phone the plan is for looking, and answering is looking (beslut-fable-2026-11-06 § 3): what
 * waits is a ringed dot on the task's room, a tap opens the task in the half sheet with its answers.
 * Builds a throwaway project on the e2e Pro account and removes it after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';
test.use({ viewport: { width: 390, height: 844 } });
test.skip(!process.env.E2E_PRO_EMAIL || !process.env.E2E_PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');

test('a waiting question is a dot on the room; a tap opens the task with its answers', async ({ page }) => {
  test.setTimeout(120_000);
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: telefon samtal', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Badrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2500 }, { x: 0, y: 2500 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Badrum', points: { points } } });
    const { data: task } = await sb.from('tasks').insert({ project_id: p.id, title: 'Kakel badrum', room_id: room.id, room_ids: [room.id], status: 'in_progress', created_by_user_id: profileId }).select('id').single();
    await sb.from('comments').insert({ project_id: p.id, task_id: task.id, entity_type: 'task', entity_id: task.id, content: 'Vilken fog?', intent: 'fraga', is_resolved: false, visible_to_client: false, created_by_user_id: profileId, author_display_name: 'Jonas' });
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    const dot = page.getByTestId('waiting-dot');
    await expect(dot).toBeVisible({ timeout: 45_000 });
    await page.screenshot({ path: 'test-results/phone-plan.png' });
    await dot.click();
    const panel = page.getByTestId('task-conversation-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('field-inbox-for-task').getByRole('button', { name: /^(Svara|Answer)$/ })).toBeVisible();
    await page.screenshot({ path: 'test-results/phone-task.png' });
  } finally {
    for (const t of ['comments', 'tasks', 'floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});
