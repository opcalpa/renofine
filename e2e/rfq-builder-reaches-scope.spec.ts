/**
 * Offertförfrågan når fram (nattprov 3 nov, jobb 3). The builder who said yes to a homeowner's quote request got
 * nothing: the copy of her project was made in his browser, where he may not read it, and the invitation was spent
 * first. Now the database makes the copy and only then accepts. This walks it on the nattprov test project: Sofia
 * asks, her overview says it waits, Jonas says yes and lands in his own copy with her rooms and tasks, the link
 * says it is used, and Sofia's overview stops waiting.
 *
 * Runs against prod data on test accounts only (E2E_HOME_* = Sofia, E2E_HOMEWORKER_* = Jonas in .env.local).
 * Each run sends one quote-request email to Jonas's alias.
 */
import { test, expect, type Browser } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { login } from './helpers/auth';

const HOME = { email: process.env.E2E_HOME_EMAIL ?? '', password: process.env.E2E_HOME_PASSWORD ?? '' };
const BUILDER = { email: process.env.E2E_HOMEWORKER_EMAIL ?? '', password: process.env.E2E_HOMEWORKER_PASSWORD ?? '' };
const PROJECT_ID = '807c30c4-d06d-4c9d-bf4d-8b7b9f96cea7'; // "Källaren och hallen"

test.skip(!HOME.email || !BUILDER.email, 'E2E_HOME_* / E2E_HOMEWORKER_* not set');
test.setTimeout(150_000);

async function signedIn(account: { email: string; password: string }) {
  const sb = createClient(process.env.VITE_SUPABASE_URL ?? '', process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '');
  const { error } = await sb.auth.signInWithPassword(account);
  if (error) throw error;
  return sb;
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  return page;
}

test('the builder says yes to a quote request and gets the scope in a project of his own', async ({ browser }) => {
  const homeDb = await signedIn(HOME);
  const builderDb = await signedIn(BUILDER);
  // Start clean: no earlier request to Jonas on this project, no earlier copy of his.
  await homeDb.from('project_invitations').delete().eq('project_id', PROJECT_ID).eq('email', BUILDER.email);
  await builderDb.from('projects').delete().eq('source_rfq_project_id', PROJECT_ID);
  const { count: sourceRooms } = await homeDb.from('rooms').select('id', { count: 'exact', head: true }).eq('project_id', PROJECT_ID);
  const { count: sourceTasks } = await homeDb.from('tasks').select('id', { count: 'exact', head: true }).eq('project_id', PROJECT_ID);

  // Sofia asks for a quote, and her overview says it waits instead of asking her again.
  const home = await newPage(browser);
  await login(home, HOME.email, HOME.password);
  await home.goto(`/projects/${PROJECT_ID}?tab=planning`);
  await home.getByRole('button', { name: 'Be om offert' }).first().click();
  await home.getByPlaceholder('byggare@foretag.se').fill(BUILDER.email);
  await home.getByRole('button', { name: 'Skicka inbjudan' }).click();
  await expect(home.getByText('Inbjudan skickad!').first()).toBeVisible({ timeout: 15000 });
  await home.getByRole('dialog').getByRole('button', { name: /Stäng|Close/ }).first().click();
  await expect(home.getByRole('dialog')).toHaveCount(0);
  await expect(home.getByTestId('homeowner-next')).toContainText(`Väntar på svar från ${BUILDER.email}, skickad i dag.`, { timeout: 15000 });
  await expect(home.getByRole('button', { name: 'Be fler om offert' })).toBeVisible();

  const { data: invitation, error } = await homeDb
    .from('project_invitations')
    .select('token, status')
    .eq('project_id', PROJECT_ID)
    .eq('email', BUILDER.email)
    .single();
  expect(error).toBeNull();
  expect(invitation?.status).toBe('pending');

  // Jonas says yes and lands in his own copy of the scope.
  const builder = await newPage(browser);
  await login(builder, BUILDER.email, BUILDER.password);
  await builder.goto(`/invitation?token=${invitation!.token}`);
  await builder.getByRole('button', { name: 'Visa och skapa offert' }).click();
  await expect(builder).toHaveURL(/\/projects\/[0-9a-f-]{36}\?welcome=rfq/, { timeout: 25000 });
  const copyId = builder.url().match(/\/projects\/([0-9a-f-]{36})/)![1];
  expect(copyId).not.toBe(PROJECT_ID);
  await expect(builder.getByText('Projektet går inte att öppna här')).toHaveCount(0);

  const { data: copy } = await builderDb.from('projects').select('source_rfq_project_id, name').eq('id', copyId).single();
  expect(copy?.source_rfq_project_id).toBe(PROJECT_ID);
  const { count: copyRooms } = await builderDb.from('rooms').select('id', { count: 'exact', head: true }).eq('project_id', copyId);
  const { count: copyTasks } = await builderDb.from('tasks').select('id', { count: 'exact', head: true }).eq('project_id', copyId);
  expect(copyRooms).toBe(sourceRooms);
  expect(copyTasks).toBe(sourceTasks);

  // The link is used: it says so in Swedish and points to his projects.
  await builder.goto(`/invitation?token=${invitation!.token}`);
  await expect(builder.getByText('Du har redan tackat ja till den här inbjudan.', { exact: false })).toBeVisible({ timeout: 15000 });

  // Sofia's overview stops waiting.
  await home.goto(`/projects/${PROJECT_ID}?tab=planning`);
  await expect(home.getByRole('button', { name: 'Be om offert' }).first()).toBeVisible({ timeout: 20000 });
  await expect(home.getByText(/Väntar på svar från/)).toHaveCount(0);
});
