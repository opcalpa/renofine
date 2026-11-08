/**
 * Arbetskortet har tre band (beslut-fable-2026-11-08-arbetskortet).
 * Blind reviews 6 and 8 nov found the composer only after scrolling past the form, photos and dates, and
 * stopped at "Tilldela: Unassigned" next to "Läses av Jonas". Now:
 * - Jonas's question stands at the top of the card with Svara, above Beskrivning;
 * - the answer from the card becomes a child of the question and the band goes away;
 * - Meddelanden is always on the card, last, with its composer;
 * - "På jobbet: Jonas (via länken)" under the title; no "Interna anteckningar" field.
 * Throwaway project with a worker link on the e2e Pro account, removed after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('The job card has three bands', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_* not set');
  test.setTimeout(120_000);

  let projectId = '';
  let taskId = '';
  let questionId = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sb: any;
  const stamp = `e2e-${Date.now()}`;
  const QUESTION = `Vilken fog ska jag ta? ${stamp}`;
  const ANSWER = `Grå, Ardex G8 ${stamp}`;

  test.beforeAll(async () => {
    const session = await signIn('pro');
    sb = session.sb;
    const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
    projectId = (must(await sb.from('projects').insert({ name: 'e2e: arbetskortet', owner_id: session.profileId, status: 'active' }).select('id').single()) as { id: string }).id;
    taskId = (must(await sb.from('tasks').insert({
      project_id: projectId, title: 'Kakelsättning badrum', description: 'Kakla väggarna i badrummet.',
      status: 'in_progress', created_by_user_id: session.profileId,
    }).select('id').single()) as { id: string }).id;
    must(await sb.from('worker_access_tokens').insert({
      project_id: projectId, created_by_user_id: session.profileId, worker_name: 'Jonas', worker_language: 'sv',
      assigned_task_ids: [taskId],
    }));
    // His question, as the worker page stores it.
    questionId = (must(await sb.from('comments').insert({
      project_id: projectId, task_id: taskId, entity_type: 'task', entity_id: taskId, content: QUESTION,
      intent: 'fraga', is_resolved: false, visible_to_client: false,
      created_by_user_id: session.profileId, author_display_name: 'Jonas (worker)',
    }).select('id').single()) as { id: string }).id;
  });

  test.afterAll(async () => {
    if (!projectId) return;
    await sb.from('comments').delete().eq('project_id', projectId);
    await sb.from('worker_access_tokens').delete().eq('project_id', projectId);
    await sb.from('tasks').delete().eq('project_id', projectId);
    await sb.from('projects').delete().eq('id', projectId);
  });

  test('the question is on top with Svara; the answer clears it; Meddelanden stays last; På jobbet names Jonas', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=tasks&entityId=${taskId}`);

    const band = page.getByTestId('field-inbox-for-task');
    await expect(band).toBeVisible({ timeout: 45_000 });
    await expect(band).toContainText(QUESTION);
    await page.screenshot({ path: 'test-results/job-card-band-1.png' });

    // Band 1 sits above the work: the question comes before Beskrivning.
    const description = page.locator('#edit-task-description');
    const bandBox = await band.boundingBox();
    const descBox = await description.boundingBox();
    expect(bandBox && descBox && bandBox.y < descBox.y).toBeTruthy();

    // Who is on the job, under the title; a link is not an account.
    await expect(page.getByTestId('on-the-job')).toContainText(/Jonas \((via länken|via link)\)/);

    // One mechanism for "only the firm": no internal-notes field.
    await expect(page.locator('#edit-task-internal-notes')).toHaveCount(0);
    await expect(page.getByText(/Interna anteckningar|Internal notes/)).toHaveCount(0);

    // Meddelanden is last: its composer comes after Beskrivning.
    const composer = page.getByPlaceholder(/Write a comment|Skriv en kommentar/i).last();
    await expect(composer).toBeVisible();
    const composerBox = await composer.boundingBox();
    expect(descBox && composerBox && composerBox.y > descBox.y).toBeTruthy();

    // Writing to him needs no scroll past the form: the link under the title lands in the composer.
    await page.getByTestId('jump-to-conversation').click();
    await expect(composer).toBeFocused();
    await expect(composer).toBeInViewport();

    // Answer from the card.
    await band.getByRole('button', { name: /^(Svara|Answer|Reply)$/ }).click();
    await band.getByPlaceholder(/Skriv ditt svar|Write your answer|Write your reply/i).fill(ANSWER);
    await band.getByRole('button', { name: /^(Skicka|Send)$/ }).click();
    await expect(page.getByTestId('field-inbox-for-task')).toHaveCount(0, { timeout: 15_000 });

    // The answer is the question's child, in the job's thread.
    await expect.poll(async () => {
      const { data } = await sb.from('comments').select('parent_comment_id, task_id').eq('content', ANSWER).maybeSingle();
      return data ? `${data.parent_comment_id}|${data.task_id}` : '';
    }, { timeout: 15_000 }).toBe(`${questionId}|${taskId}`);
    // The thread reloads on the answer (commentsChanged), not only when realtime arrives.
    await expect(page.getByText(ANSWER).first()).toBeAttached({ timeout: 30_000 });
  });
});
