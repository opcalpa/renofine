/**
 * "Förstår inte" is not a dead end (Carl 2026-11-04): when a note reports work that
 * has no task, the router names the task, and Renaida offers two ways out, create
 * it (as finished work when the note says so) or keep the note on the room.
 *
 * The router's answer is intercepted, so this runs free and changes nothing:
 * Genomför is never pressed. Needs the e2e Pro account and its demo project.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('Renaida: work with no task', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(90_000);

  let projectId = '';
  let roomId = '';
  test.beforeAll(async () => {
    const { sb, profileId } = await signIn('pro');
    const { data: projects } = await sb.from('projects').select('id').eq('owner_id', profileId).ilike('name', 'Demo:%').limit(1);
    test.skip(!projects?.length, 'the e2e Pro account has no demo project');
    projectId = projects![0].id;
    const { data: rooms } = await sb.from('rooms').select('id,name').eq('project_id', projectId);
    roomId = rooms?.find((r) => /badrum/i.test(r.name))?.id ?? rooms?.[0]?.id ?? '';
  });

  test('offers to add the work as finished, or to keep the note on the room', async ({ page }) => {
    await page.route('**/functions/v1/agent-route', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          transcript: 'Golvvärmen i badrummet är inkopplad och klar.',
          refusals: [],
          proposals: [{
            id: 'p1',
            summary: 'Det finns inget arbete för golvvärme.',
            confidence: 0.2,
            action: {
              type: 'unknown',
              rawText: 'Golvvärmen i badrummet är inkopplad och klar.',
              reason: 'Det finns inget arbete för golvvärme.',
              taskTitle: 'Golvvärme',
              roomId,
              roomName: 'Badrum',
              workDone: true,
            },
          }],
        }),
      }),
    );

    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}`);
    // Renaida takes the project from the loaded page; typing earlier falls back to
    // "your most relevant project" (BACKLOG renaida-project-race-2026-11-04).
    await expect(page.getByRole('heading', { name: /Demo:/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Renaida' }).click();
    const input = page.getByPlaceholder(/uppdatering|update|Ask about|Fråga/i).last();
    await input.fill('Golvvärmen i badrummet är inkopplad och klar.');
    await input.press('Enter');

    const suggestion = page.getByTestId('renaida-suggestion');
    await expect(suggestion).toBeVisible({ timeout: 30_000 });
    const addTask = suggestion.getByRole('button', { name: /(Lägg in ”Golvvärme” i Badrum som klart arbete|Add “Golvvärme” in Badrum as finished work)/ });
    const keepNote = suggestion.getByRole('button', { name: /(Spara som anteckning på|Save as a note on) Badrum/ });
    await expect(addTask).toBeVisible();
    await expect(keepNote).toBeVisible();

    // Nothing is chosen for the user: Genomför waits for a choice.
    const confirm = page.getByRole('button', { name: /^(Genomför|Apply|Confirm)$/ });
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveClass(/bg-primary/);

    await addTask.click();
    await expect(addTask).toHaveAttribute('aria-pressed', 'true');
    await expect(confirm).toBeEnabled();

    // One choice at a time; clicking the other moves it.
    await keepNote.click();
    await expect(keepNote).toHaveAttribute('aria-pressed', 'true');
    await expect(addTask).toHaveAttribute('aria-pressed', 'false');

    await suggestion.screenshot({ path: 'test-results/renaida-suggestion.png' });
    await page.screenshot({ path: 'test-results/renaida-suggestion-panel.png' });
    await expect(page.getByText(/RAG-eval|Jag utgår från|I'm working from/)).toHaveCount(0);
  });
});
