/**
 * Getting a drawing onto the canvas.
 *
 * Two gaps this covers:
 *   B — the planner could only upload a NEW image, so a drawing the project
 *       already held had to be downloaded and uploaded again to be traced.
 *   C — PDFs were rejected outright, even though the rasterizer already
 *       existed for the import path.
 *
 * The demo project is readable by guests (its own storage policy), so the
 * picker has real files to list here — including a PDF.
 */
import fs from 'node:fs';
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, countShapes } from './lib/demoPlanner';

/** Playwright resolves relative paths from the project root. */
const FIXTURE_PDF = 'e2e/fixtures/tvasidig-ritning.pdf';

/** One button in ("Ladda upp en ritning"): the picker offers the project's files and the computer. */
async function openUnderlayMenu(page: Page): Promise<void> {
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
}

test.describe('Underlag på canvasen', () => {
  test('knappen erbjuder både projektets filer och en ny uppladdning', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    await openUnderlayMenu(page);
    await expect(page.getByTestId('underlay-picker-upload')).toBeVisible();
  });

  test('väljaren listar ritningar som redan finns i projektet', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    await openUnderlayMenu(page);

    await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
    // The demo ships images and a PDF under its own storage prefix.
    await expect
      .poll(async () => page.getByTestId('underlay-candidate').count(), { timeout: 15000 })
      .toBeGreaterThan(0);
  });

  test('en ritning kan visas stor innan den väljs, och Tillbaka går tillbaka till listan (Carl 19 okt)', async ({ page }) => {
    // The demo holds no files since 18 Oct, so the project's storage answers with one stored PDF,
    // named the way an upload names it (a time stamp in front).
    const pdf = fs.readFileSync('e2e/fixtures/vektorplan-tre-rum.pdf');
    await page.route('**/storage/v1/object/list/project-files', async (route) => {
      const { prefix } = route.request().postDataJSON() as { prefix: string };
      const top = prefix.split('/').filter(Boolean).length === 2;
      await route.fulfill({ json: top ? [{ name: '1792354338047-Furusundsgatan-Layout.pdf', id: 'f1', metadata: { mimetype: 'application/pdf' } }] : [] });
    });
    await page.route('**/storage/v1/object/sign/project-files/**', async (route) => {
      if (route.request().method() === 'POST') {
        const path = new URL(route.request().url()).pathname.split('/object/sign/')[1];
        await route.fulfill({ json: { signedURL: `/object/sign/${path}?token=e2e` } });
      } else await route.fulfill({ body: pdf, contentType: 'application/pdf' });
    });
    await openDemoPlanner(page, { blank: true });
    const before = await countShapes(page, 'image');
    await openUnderlayMenu(page);
    const candidates = page.getByTestId('underlay-candidate');
    await expect(candidates).toHaveCount(1, { timeout: 15000 });
    // No upload's time stamp in front of the name.
    await expect(candidates.first()).toContainText('Furusundsgatan-Layout.pdf');
    await expect(candidates.first()).not.toContainText('1792354338047');

    await page.getByTestId('underlay-candidate-preview').first().click();
    const preview = page.getByTestId('underlay-preview');
    await expect(preview.locator('img')).toBeVisible({ timeout: 20000 });
    if (process.env.RF_SHOTS) await page.getByTestId('underlay-picker').screenshot({ path: `${process.env.RF_SHOTS}/underlay-preview.png` });
    await page.getByTestId('underlay-preview-back').click();
    await expect(preview).toHaveCount(0);
    await expect(candidates.first()).toBeVisible();
    expect(await countShapes(page, 'image')).toBe(before);
  });

  test('en bild ur projektets filer hamnar som lager utan ny uppladdning', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const before = await countShapes(page, 'image');

    await openUnderlayMenu(page);
    await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });

    // Pick by NAME, not by thumbnail: the thumbnail is a signed transform that
    // may or may not be available to a guest, and an image is an image either
    // way. An image is referenced where it lies rather than copied.
    const candidates = page.getByTestId('underlay-candidate');
    await expect.poll(async () => candidates.count(), { timeout: 15000 }).toBeGreaterThan(0);

    const count = await candidates.count();
    let picked = false;
    for (let i = 0; i < count; i++) {
      const c = candidates.nth(i);
      const label = (await c.innerText()).toLowerCase();
      if (/\.(png|jpe?g|webp)\b/.test(label)) {
        await c.click();
        picked = true;
        break;
      }
    }
    expect(picked, 'demoprojektet ska ha minst en bild att välja').toBe(true);

    // Asserting the DELTA, not a total: the demo has its own geometry.
    await expect
      .poll(async () => countShapes(page, 'image'), { timeout: 15000 })
      .toBe(before + 1);
    // A picture has nothing to read: what can be done with it is offered right there.
    await expect(page.getByTestId('layer-next-steps')).toBeVisible();
    await expect(page.getByTestId('layer-step-trace')).toBeVisible();
    await expect(page.getByTestId('layer-step-calibrate')).toBeVisible();
    // One AI road, not two: tracing IS the AI read (the old four-step dialog is gone).
    await expect(page.getByTestId('layer-step-ai')).toHaveCount(0);
  });

  test('en flersidig PDF frågar vilken sida innan något läggs in', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const before = await countShapes(page, 'image');

    await openUnderlayMenu(page);
    // The input is hidden by design; setInputFiles does not need it visible.
    await page.getByTestId('underlay-picker-file').setInputFiles(FIXTURE_PDF);

    await expect(page.getByTestId('underlay-page-dialog')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('underlay-page-1')).toBeVisible();
    await expect(page.getByTestId('underlay-page-2')).toBeVisible();
    // Nothing has landed on the canvas while the question is open.
    expect(await countShapes(page, 'image')).toBe(before);
  });

  test('att avbryta sidvalet lägger inte in något', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const before = await countShapes(page, 'image');

    await openUnderlayMenu(page);
    await page.getByTestId('underlay-picker-file').setInputFiles(FIXTURE_PDF);
    await expect(page.getByTestId('underlay-page-dialog')).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: 'Avbryt' }).click();
    await expect(page.getByTestId('underlay-page-dialog')).toBeHidden();
    expect(await countShapes(page, 'image')).toBe(before);
  });

  test('filväljaren tar emot PDF, inte bara bilder', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    await openUnderlayMenu(page);
    const accept = await page.getByTestId('underlay-picker-file').getAttribute('accept');
    expect(accept).toContain('application/pdf');
    expect(accept).toContain('image/');
  });
});
