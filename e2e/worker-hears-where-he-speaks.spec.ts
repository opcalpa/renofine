/**
 * Hantverkaren hör där han talar (beslut-fable-2026-11-08-hantverkaren-hor).
 * Blind review 6 nov: the builder's line reached Jonas, but only in the list view behind an unlabelled icon;
 * the room view, where he lands, showed nothing. Now:
 * - the job card says who reads before you write ("Read by Jonas"; "Only the firm" when locked),
 * - Jonas's page shows the line in Meddelanden under his composer without touching the view toggle,
 *   marked "ny" since his last visit, and the locked line is not there.
 * Throwaway project with a worker link on the e2e Pro account, removed after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('The worker hears where he speaks', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_* not set');
  test.setTimeout(120_000);

  let projectId = '';
  let taskId = '';
  let token = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sb: any;
  const stamp = `e2e-${Date.now()}`;

  test.beforeAll(async () => {
    const session = await signIn('pro');
    sb = session.sb;
    const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
    projectId = (must(await sb.from('projects').insert({ name: 'e2e: hantverkaren hör', owner_id: session.profileId, status: 'active' }).select('id').single()) as { id: string }).id;
    taskId = (must(await sb.from('tasks').insert({ project_id: projectId, title: 'Kakelsättning badrum', status: 'in_progress', created_by_user_id: session.profileId }).select('id').single()) as { id: string }).id;
    token = (must(await sb.from('worker_access_tokens').insert({
      project_id: projectId, created_by_user_id: session.profileId, worker_name: 'Jonas', worker_language: 'sv',
      assigned_task_ids: [taskId],
      // He was here yesterday: what the builder writes now is new to him.
      last_accessed_at: new Date(Date.now() - 26 * 3600_000).toISOString(),
    }).select('token').single()) as { token: string }).token;
  });

  test.afterAll(async () => {
    if (!projectId) return;
    await sb.from('comments').delete().eq('project_id', projectId);
    await sb.from('worker_access_tokens').delete().eq('project_id', projectId);
    await sb.from('tasks').delete().eq('project_id', projectId);
    await sb.from('projects').delete().eq('id', projectId);
  });

  test('the card names Jonas; his page shows the line on landing, marked new; Only the firm stays with the firm', async ({ page, browser }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=tasks&entityId=${taskId}`);
    const composer = page.getByPlaceholder(/Write a comment|Skriv en kommentar/i).last();
    await expect(composer).toBeVisible({ timeout: 45_000 });

    const readers = page.getByTestId('task-readers').last();
    await expect(readers).toContainText('Jonas', { timeout: 15_000 });

    await composer.fill(`Kom 07 i morgon ${stamp}`);
    await page.getByRole('button', { name: /Post comment|Posta kommentar/i }).last().click();
    await expect(composer).toHaveValue('', { timeout: 10_000 });

    await page.getByRole('button', { name: /Only the firm|Bara firman/ }).last().click();
    await expect(readers).toContainText(/Only the firm reads|Bara firman läser/);
    await composer.fill(`Kunden betalar sent ${stamp}`);
    await page.getByRole('button', { name: /Post comment|Posta kommentar/i }).last().click();
    await expect(composer).toHaveValue('', { timeout: 10_000 });
    // The builder's own line is shown as written, never translated for its author.
    await expect(page.getByText(`Kom 07 i morgon ${stamp}`)).toBeVisible();

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const worker = await ctx.newPage();
      await worker.goto(`/w/${token}`);
      // What the firm said since his last visit stands on top; a tap opens the conversation (beslut 18 nov § 3).
      const waiting = worker.getByTestId('worker-waiting-row');
      await expect(waiting).toBeVisible({ timeout: 45_000 });
      await expect(waiting).toContainText(`Kom 07 i morgon ${stamp}`);
      await waiting.click();
      const thread = worker.getByTestId('worker-thread');
      await expect(thread).toBeVisible();
      const line = thread.getByTestId('worker-thread-builder').filter({ hasText: `Kom 07 i morgon ${stamp}` });
      await expect(line).toBeVisible();
      await expect(line.getByTestId('worker-thread-new')).toBeVisible();
      await expect(thread).toContainText('Kakelsättning badrum');
      await expect(thread.locator('h2')).toContainText(/1 (ny|new)/);
      await expect(worker.getByText(`Kunden betalar sent ${stamp}`)).toHaveCount(0);

      // Next visit: he has been here, so nothing is new and nothing waits on top.
      await worker.reload();
      await expect(worker.getByTestId('worker-open-ask')).toBeVisible({ timeout: 45_000 });
      await expect(worker.getByTestId('worker-waiting-row')).toHaveCount(0);
      await worker.getByTestId('worker-open-ask').click();
      await expect(thread.getByTestId('worker-thread-builder').first()).toBeVisible({ timeout: 45_000 });
      await expect(thread.getByTestId('worker-thread-new')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });
});
