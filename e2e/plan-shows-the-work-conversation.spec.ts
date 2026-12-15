/**
 * The plan shows the conversation about the work (beslut-fable-2026-11-06): a question from site
 * on a task is a "Väntar på dig" note on the task's room; clicking it opens the task's panel beside
 * the plan, the answer goes into the task's thread, and the note goes when the question is answered.
 * Writes one question and its answer on the e2e Pro account's demo copy and removes them after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';
const QUESTION = `Kaklet bakom WC:n är sprucket, vilken fog? (e2e ${Date.now()})`;

test.describe('The plan shows the work conversation', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(120_000);

  let projectId = '';
  let taskId = '';
  let taskTitle = '';
  let questionId = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sb: any;

  test.beforeAll(async () => {
    // A throwaway project of its own: the demo copy is a demo (nobody answers the field there, by design).
    const session = await signIn('pro');
    sb = session.sb;
    const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
    const project = must(await sb.from('projects').insert({ name: 'e2e: samtalet i ritningen', owner_id: session.profileId, status: 'active' }).select('id').single()) as { id: string };
    projectId = project.id;
    const plan = must(await sb.from('floor_map_plans').insert({ project_id: projectId, name: 'Plan 1', is_default: true }).select('id').single()) as { id: string };
    const room = must(await sb.from('rooms').insert({ project_id: projectId, name: 'Badrum' }).select('id').single()) as { id: string };
    const points = [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2500 }, { x: 0, y: 2500 }];
    must(await sb.from('floor_map_shapes').insert({
      project_id: projectId, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2,
      shape_data: { name: 'Badrum', points: { points } },
    }));
    taskTitle = 'Kakelsättning badrum';
    const task = must(await sb.from('tasks').insert({ project_id: projectId, title: taskTitle, room_id: room.id, room_ids: [room.id], status: 'in_progress', created_by_user_id: session.profileId }).select('id').single()) as { id: string };
    taskId = task.id;
    const q = must(await sb.from('comments').insert({
      project_id: projectId, task_id: taskId, entity_type: 'task', entity_id: taskId,
      content: QUESTION, intent: 'fraga', is_resolved: false, visible_to_client: false,
      created_by_user_id: session.profileId, author_display_name: 'Jonas',
    }).select('id').single()) as { id: string };
    questionId = q.id;
  });

  test.afterAll(async () => {
    if (!projectId) return;
    await sb.from('comments').delete().eq('project_id', projectId);
    await sb.from('tasks').delete().eq('project_id', projectId);
    await sb.from('floor_map_shapes').delete().eq('project_id', projectId);
    await sb.from('rooms').delete().eq('project_id', projectId);
    await sb.from('floor_map_plans').delete().eq('project_id', projectId);
    await sb.from('projects').delete().eq('id', projectId);
  });

  test('the question is a note on the room, answered from the panel, and the note goes', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=spaceplanner&subtab=floorplan`);

    const note = page.getByTestId('waiting-callout').filter({ hasText: 'Kaklet bakom WC:n' });
    await expect(note).toBeVisible({ timeout: 45_000 });
    await expect(note).toContainText(/Väntar på dig|Waiting for you/);
    await page.screenshot({ path: 'test-results/plan-waiting-note.png' });

    await note.click();
    const panel = page.getByTestId('task-conversation-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('task-panel-title')).toHaveText(taskTitle);
    await expect(panel.getByTestId('field-inbox-for-task')).toContainText('Kaklet bakom WC:n');
    await page.screenshot({ path: 'test-results/plan-task-panel.png' });

    const inbox = panel.getByTestId('field-inbox-for-task');
    await inbox.getByRole('button', { name: /^(Svara|Answer)$/ }).click();
    await inbox.getByRole('textbox').fill('Grå fog, Ardex G8');
    await inbox.getByRole('button', { name: /^(Skicka|Send)$/ }).click();

    await expect(note).toHaveCount(0, { timeout: 10_000 });
    await expect(inbox).toHaveCount(0);
    // The answer is in the task's thread, under the question, in the same panel.
    await expect(panel.getByText('Grå fog, Ardex G8')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: 'test-results/plan-task-panel-answered.png' });

    const { data: answer } = await sb.from('comments').select('task_id, content').eq('parent_comment_id', questionId).single();
    expect(answer).toEqual({ task_id: taskId, content: 'Grå fog, Ardex G8' });
  });

  test('Arbeten i rummet opens the task, and ‹ goes back to the room', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=spaceplanner&subtab=floorplan`);
    // The room's name is drawn on the canvas; its floor in the status row says the plan is there.
    await expect(page.getByText(/^(Golv|Floor) 7[,.]5 m²$/)).toBeVisible({ timeout: 45_000 });
    const canvas = page.locator('canvas').first();
    const box = (await canvas.boundingBox())!;
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2 + 80);
    const roomPanel = page.getByTestId('room-floor-panel');
    await expect(roomPanel).toBeVisible();
    await roomPanel.getByTestId('row-room-jobs-toggle').click();
    await roomPanel.getByTestId('room-job-line').filter({ hasText: taskTitle }).click();

    const panel = page.getByTestId('task-conversation-panel');
    await expect(panel.getByTestId('task-panel-title')).toHaveText(taskTitle);
    await expect(roomPanel).toHaveCount(0);
    await panel.getByTestId('task-panel-back').click();
    await expect(page.getByTestId('room-floor-panel')).toBeVisible();
    await expect(panel).toHaveCount(0);
  });
});
