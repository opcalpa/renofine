/**
 * The user can always steer Renaida by hand (Carl 2026-11-05): a confident
 * proposal on the wrong task can be moved to ANY task in the project, and the
 * values a proposal writes (%, amount, name) can be changed before Genomför.
 *
 * The router's answer is intercepted, so this runs free and changes nothing:
 * Genomför is never pressed. Needs the e2e Pro account and its demo project.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('Renaida: steer by hand', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(90_000);

  let projectId = '';
  let tasks: { id: string; title: string }[] = [];
  test.beforeAll(async () => {
    const { sb, profileId } = await signIn('pro');
    const { data: projects } = await sb.from('projects').select('id').eq('owner_id', profileId).ilike('name', 'Demo:%').limit(1);
    test.skip(!projects?.length, 'the e2e Pro account has no demo project');
    projectId = projects![0].id;
    const { data } = await sb.from('tasks').select('id,title').eq('project_id', projectId).order('title');
    tasks = (data ?? []).filter((t) => t.title);
    test.skip(tasks.length < 2, 'the demo project needs two tasks');
  });

  test('moves a confident pick to another task and changes the values', async ({ page }) => {
    const [guessed, meant] = tasks;
    await page.route('**/functions/v1/agent-route', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          transcript: 'Klart där, och köp 10 kvm klinker.',
          refusals: [],
          proposals: [
            { id: 'p1', summary: `Sätt ”${guessed.title}” till 100 %`, confidence: 0.9, matchConfidence: 0.9,
              action: { type: 'set_progress', taskId: guessed.id, progress: 100 } },
            { id: 'p2', summary: 'Köp klinker', confidence: 0.9,
              action: { type: 'create_purchase', item: 'Klinker', quantity: 10, unit: 'kvm' } },
          ],
        }),
      }),
    );

    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}`);
    await expect(page.getByRole('heading', { name: /Demo:/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Renaida' }).click();
    const input = page.getByPlaceholder(/uppdatering|update|Ask about|Fråga/i).last();
    await input.fill('Klart där, och köp 10 kvm klinker.');
    await input.press('Enter');

    const confirm = page.getByRole('button', { name: /^(Genomför|Apply|Confirm)$/ });
    await expect(confirm).toBeVisible({ timeout: 30_000 });
    await expect(confirm).toHaveClass(/bg-primary/);

    // A confident pick has no list; "Fel arbete?" opens every task in the project.
    await expect(page.getByTestId('proposal-task-picker')).toHaveCount(0);
    await page.getByRole('button', { name: /(Fel arbete\? Välj ett annat|Wrong task\? Pick another)/ }).click();
    const picker = page.getByTestId('proposal-task-picker');
    await expect(picker.locator('option', { hasText: meant.title })).toHaveCount(1, { timeout: 10_000 });
    await picker.selectOption(meant.id);
    await expect(page.getByText(`→ ${meant.title}`)).toBeVisible();

    // Values: 100 % becomes 80 %, 10 kvm becomes 12 kvm.
    const change = page.getByRole('button', { name: /^(Ändra|Change)$/ });
    await change.first().click();
    const progress = page.getByLabel(/(Klart \(%\)|Done \(%\))/);
    await progress.fill('80');
    await page.getByRole('button', { name: /^(Klar|Done)$/ }).click();
    await expect(page.getByText(/(Framsteg|Progress): 80%/)).toBeVisible();
    await expect(page.getByText(/(ändrat av dig|changed by you)/).first()).toBeVisible();

    await change.last().click();
    await page.getByLabel(/^(Antal|Amount)$/).fill('12');
    await page.screenshot({ path: 'test-results/renaida-steer-editing.png' });
    await page.getByRole('button', { name: /^(Klar|Done)$/ }).click();
    await expect(page.getByText(/Klinker · 12 kvm/)).toBeVisible();

    await expect(confirm).toBeEnabled();
    await page.locator('.rounded-lg.border.bg-card').filter({ has: confirm }).screenshot({ path: 'test-results/renaida-steer.png' });
  });
});
