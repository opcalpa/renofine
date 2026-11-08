/**
 * Arbetets tråd har en adress och tre läsare (beslut-fable-2026-11-06-trad): what the builder writes on the
 * job card reaches the worker's link; a line marked Intern reaches neither the worker nor the customer.
 * Before: the job card wrote task_id and the worker read entity_id, so nothing the builder wrote there arrived.
 * Builds a throwaway project with a worker link on the e2e Pro account and removes it after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';
const URL = process.env.VITE_SUPABASE_URL ?? '';
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? '';

test.describe('One thread per task', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD || !URL, 'E2E_PRO_* / VITE_SUPABASE_* not set');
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
    projectId = (must(await sb.from('projects').insert({ name: 'e2e: arbetets tråd', owner_id: session.profileId, status: 'active' }).select('id').single()) as { id: string }).id;
    taskId = (must(await sb.from('tasks').insert({ project_id: projectId, title: 'Kakelsättning badrum', status: 'in_progress', created_by_user_id: session.profileId }).select('id').single()) as { id: string }).id;
    token = (must(await sb.from('worker_access_tokens').insert({
      project_id: projectId, created_by_user_id: session.profileId, worker_name: 'Jonas', worker_language: 'sv', assigned_task_ids: [taskId],
    }).select('token').single()) as { token: string }).token;
  });

  test.afterAll(async () => {
    if (!projectId) return;
    await sb.from('comments').delete().eq('project_id', projectId);
    await sb.from('worker_access_tokens').delete().eq('project_id', projectId);
    await sb.from('tasks').delete().eq('project_id', projectId);
    await sb.from('projects').delete().eq('id', projectId);
  });

  test('the job card reaches the worker; Intern does not', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=tasks&entityId=${taskId}`);
    const composer = page.getByPlaceholder(/Write a comment|Skriv en kommentar/i).last();
    await expect(composer).toBeVisible({ timeout: 45_000 });

    await composer.fill(`Kom 07 i morgon ${stamp}`);
    await page.getByRole('button', { name: /Post comment|Posta kommentar/i }).last().click();
    await expect(page.getByText(`Kom 07 i morgon ${stamp}`)).toBeVisible({ timeout: 10_000 });

    await expect(composer).toHaveValue('', { timeout: 10_000 });
    await composer.fill(`Kunden betalar sent ${stamp}`);
    await page.getByRole('button', { name: /Only the firm|Bara firman/ }).last().click();
    await page.getByRole('button', { name: /Post comment|Posta kommentar/i }).last().click();
    await expect(composer).toHaveValue('', { timeout: 10_000 });
    await expect(page.getByText(`Kunden betalar sent ${stamp}`)).toBeVisible({ timeout: 10_000 });

    const { data: rows } = await sb.from('comments').select('content, task_id, entity_type, entity_id, internal, visible_to_client').eq('project_id', projectId).order('created_at');
    expect(rows).toEqual([
      { content: `Kom 07 i morgon ${stamp}`, task_id: taskId, entity_type: 'task', entity_id: taskId, internal: false, visible_to_client: true },
      { content: `Kunden betalar sent ${stamp}`, task_id: taskId, entity_type: 'task', entity_id: taskId, internal: true, visible_to_client: false },
    ]);

    const res = await fetch(`${URL}/functions/v1/get-worker-data`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ANON}`, apikey: ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(res.ok).toBe(true);
    const body = JSON.stringify(await res.json());
    expect(body).toContain(`Kom 07 i morgon ${stamp}`);
    expect(body).not.toContain(`Kunden betalar sent ${stamp}`);
  });
});
