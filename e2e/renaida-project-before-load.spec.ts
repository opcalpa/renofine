/**
 * What you tell Renaida inside a project lands in that project, even when you
 * type before the project page has loaded (card renaida-project-race-2026-11-04).
 * Before the fix the panel fell back to "your most relevant project" and said
 * "Jag utgår från ditt projekt …" while the page showed another one.
 *
 * The project's own load is held back and the router is intercepted, so this
 * runs free and changes nothing. Needs the e2e Pro account and its demo project.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('Renaida: the project on screen', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(90_000);

  let projectId = '';
  test.beforeAll(async () => {
    const { sb, profileId } = await signIn('pro');
    const { data } = await sb.from('projects').select('id').eq('owner_id', profileId).ilike('name', 'Demo:%').limit(1);
    test.skip(!data?.length, 'the e2e Pro account has no demo project');
    projectId = data![0].id;
  });

  test('a message typed before the page loads goes to the project in the address', async ({ page }) => {
    let routedProjectId: string | null = null;
    await page.route('**/functions/v1/agent-route', async (route) => {
      routedProjectId = (route.request().postDataJSON() as { projectId?: string }).projectId ?? null;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ transcript: 'Klart i badrummet.', refusals: [], proposals: [] }),
      });
    });

    await login(page, PRO_EMAIL, PRO_PASSWORD);

    let holdProject = true;
    await page.route(`**/rest/v1/projects?*id=eq.${projectId}*`, async (route) => {
      while (holdProject) await new Promise((r) => setTimeout(r, 200));
      await route.continue();
    });

    await page.goto(`/projects/${projectId}`);
    await page.getByRole('button', { name: 'Renaida' }).click();
    const input = page.getByPlaceholder(/uppdatering|update|Ask about|Fråga/i).last();
    await input.fill('Klart i badrummet.');
    await input.press('Enter');

    await expect.poll(() => routedProjectId, { timeout: 30_000 }).toBe(projectId);
    await expect(page.getByText(/Jag utgår från ditt projekt|I'm using your project/)).toHaveCount(0);
    holdProject = false;
  });
});
