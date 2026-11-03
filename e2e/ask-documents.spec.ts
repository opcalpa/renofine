/**
 * "Fråga dina projektdokument" (2026-11-03, docs/rag-projektdokument-2026-11.md § 6):
 * the owner asks in Filer, gets the answer with its source, and the source opens the PDF
 * on the cited page. A question the documents cannot answer says so instead of guessing.
 *
 * Runs on the e2e Pro account's project "RAG-eval A", seeded by `node evals/rag-seed.mjs`
 * (fixture PDFs: the kitchen fan's warranty is on page 4 of 4). Calls the real
 * ask-documents function, so it costs a few öre and needs the live demo backend.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn, ensureProject } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('Fråga dina projektdokument', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(90_000);

  let projectId = '';
  test.beforeAll(async () => {
    const { sb, profileId } = await signIn('pro');
    projectId = await ensureProject(sb, profileId, 'RAG-eval A');
    const { count } = await sb.from('document_chunks').select('id', { count: 'exact', head: true }).eq('project_id', projectId);
    test.skip(!count, 'RAG-eval A has no indexed pieces: run `node evals/rag-seed.mjs`');
  });

  test('the answer cites the page, and the source opens the PDF there', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=files`);

    const panel = page.getByTestId('ask-documents');
    await expect(panel).toBeVisible({ timeout: 30_000 });
    // Upload stays the page's only filled button; asking is secondary.
    await expect(panel.locator('button[type=submit]')).not.toHaveClass(/bg-primary/);

    await panel.getByRole('textbox').fill('Hur lång garanti har köksfläkten?');
    await panel.locator('button[type=submit]').click();

    const answer = page.getByTestId('ask-documents-answer');
    await expect(answer).toBeVisible({ timeout: 45_000 });
    await expect(answer).toContainText('5 års garanti');
    const source = answer.locator('li button').first();
    await expect(source).toContainText(/Flakt bruksanvisning\.pdf, (sida|page) 4/);

    await source.click();
    await expect(page.getByRole('dialog')).toContainText('4/4', { timeout: 20_000 });
  });

  test('a question the documents cannot answer says so, with no source', async ({ page }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=files`);

    const panel = page.getByTestId('ask-documents');
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await panel.getByRole('textbox').fill('Vad kostade golvvärmen i sovrummet?');
    await panel.locator('button[type=submit]').click();

    const answer = page.getByTestId('ask-documents-answer');
    await expect(answer).toBeVisible({ timeout: 45_000 });
    await expect(answer).toContainText(/Det står inte i projektets dokument|It doesn't say in the project's documents/);
    await expect(answer.locator('li')).toHaveCount(0);
  });
});
