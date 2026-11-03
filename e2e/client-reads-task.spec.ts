/**
 * Kunden läser arbetet, ändrar det inte (nattprov 3 nov, nattprov-kunden-far-firmans-arbetsdialog). Anna got the
 * firm's editing dialog: internal notes, a bin that said "Arbetet togs bort" for a task that stayed, and the firm's
 * material cost. Now the dialog is read only for her, and the notes and the cost live where only the firm reads them.
 *
 * The project is in its quote phase, where the customer is sent to the quote, so the run sets it active and puts it
 * back. Test accounts only (E2E_FIRM_* = Marek, E2E_CLIENT_* = Anna in .env.local).
 */
import { test, expect, type Browser } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const CLIENT = { email: process.env.E2E_CLIENT_EMAIL ?? '', password: process.env.E2E_CLIENT_PASSWORD ?? '' };
const PROJECT_ID = '3b199b61-9416-4bf2-8d19-2a1774e57d56'; // "Lind, Katarina Bangata 21: badrum + kök"
const NOTE = 'Kunden prutar, lägg 10 % på kaklet';

test.skip(!FIRM.email || !CLIENT.email, 'E2E_FIRM_* / E2E_CLIENT_* not set');
test.setTimeout(120_000);

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  return page;
}

test('the customer opens a task and reads it: no internal notes, no material cost, nothing to change', async ({ browser }) => {
  const firmDb = createClient(process.env.VITE_SUPABASE_URL ?? '', process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '');
  const { error: signInError } = await firmDb.auth.signInWithPassword(FIRM);
  if (signInError) throw signInError;
  const { data: project } = await firmDb.from('projects').select('status').eq('id', PROJECT_ID).single();
  const { data: task } = await firmDb.from('tasks').select('id, title, project_id').eq('project_id', PROJECT_ID).order('created_at').limit(1).single();
  await firmDb.from('task_costs').upsert({ task_id: task!.id, project_id: PROJECT_ID, internal_notes: NOTE, material_estimate: 4321 }, { onConflict: 'task_id' });
  await firmDb.from('projects').update({ status: 'active' }).eq('id', PROJECT_ID);
  try {
    const client = await newPage(browser);
    await login(client, CLIENT.email, CLIENT.password);
    await client.goto(`/projects/${PROJECT_ID}?tab=tasks&entityId=${task!.id}`);
    const dialog = client.getByRole('dialog');
    await expect(dialog.getByText(task!.title).first()).toBeVisible({ timeout: 20000 });
    await expect(dialog.getByText('Interna anteckningar')).toHaveCount(0);
    await expect(dialog.getByText(NOTE)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Uppdatera arbete/ })).toHaveCount(0);
    await expect(dialog.getByTitle('Ta bort arbete')).toHaveCount(0);
    await expect(client.getByText(/4[\s ]?321/)).toHaveCount(0);

    // The firm still has both.
    const firm = await newPage(browser);
    await login(firm, FIRM.email, FIRM.password);
    await firm.goto(`/projects/${PROJECT_ID}?tab=tasks&entityId=${task!.id}`);
    await expect(firm.getByRole('dialog').getByText('Interna anteckningar')).toBeVisible({ timeout: 20000 });
    await expect(firm.getByRole('dialog').locator('#edit-task-internal-notes')).toHaveValue(NOTE);
  } finally {
    await firmDb.from('projects').update({ status: project!.status }).eq('id', PROJECT_ID);
    await firmDb.from('task_costs').update({ internal_notes: null, material_estimate: null }).eq('task_id', task!.id);
  }
});
