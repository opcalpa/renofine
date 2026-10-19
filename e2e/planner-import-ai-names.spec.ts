/**
 * A drawing whose words are line work (an AutoCAD export: Furusundsgatan's A1 sheets) gives rooms without
 * names. The dialog then asks before anything leaves the computer; on a yes a vision model reads the names
 * from a picture of the page and they land on the rooms. The edge function is mocked: the test checks the
 * question, the yes and where the names land, not the model.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; name?: string };
const SHOTS = process.env.RF_SHOTS;

const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []) as unknown as Shape[]);

// Where the words sit on vektorplan-tre-rum.pdf (pdftotext -bbox), as a share of the page: the same drawing
// with its text taken out is the fixture.
const WORDS: Array<[string, number, number]> = [
  ['BAD', 714 / 1190.55, 257.4 / 841.89],
  ['SOVRUM', 402.7 / 1190.55, 334.5 / 841.89],
  ['HALL', 413.5 / 1190.55, 512.5 / 841.89],
  ['KÖK', 593.7 / 1190.55, 334.5 / 841.89],
];

test('en ritning utan textlager: dialogen frågar om en AI får läsa namnen, och ja ger rummen deras namn', async ({ page }) => {
  let sent = 0;
  await page.route('**/functions/v1/read-plan-names', async (route) => {
    sent++;
    const { width, height } = route.request().postDataJSON() as { width: number; height: number };
    await route.fulfill({
      json: { names: WORDS.map(([name, fx, fy]) => ({ name, x: fx * width, y: fy * height })) },
    });
  });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum-utan-text.pdf');
  await expect(page.getByTestId('vector-import-dialog')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });

  const offer = page.getByTestId('vector-import-ai-names');
  await expect(offer).toContainText('Sidan skickas då iväg');
  expect(sent).toBe(0);
  if (SHOTS) await page.getByTestId('vector-import-dialog').screenshot({ path: `${SHOTS}/ai-names-ask.png` });
  // The offer is a choice, not the way on: the dialog's one primary stays "Visa på planen".
  await expect(page.getByTestId('vector-import-dialog').locator('button.bg-primary')).toHaveCount(1);
  await expect(page.getByTestId('vector-import-confirm')).toHaveClass(/bg-primary/);

  await page.getByTestId('vector-import-ai-names-yes').click();
  await expect(offer).toContainText('AI:n läste 4 namn', { timeout: 15000 });
  expect(sent).toBe(1);
  if (SHOTS) await page.getByTestId('vector-import-dialog').screenshot({ path: `${SHOTS}/ai-names-read.png` });

  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  // Every room is named off the sheet now: the import is sure of itself and asks nothing.
  await page.waitForTimeout(500);
  await expect(page.getByTestId('import-questions-panel')).toBeHidden();
  const names = (await shapes(page)).filter((s) => s.type === 'room').map((s) => (s.name ?? '').toUpperCase());
  for (const [word] of WORDS) expect(names.some((n) => n.includes(word))).toBe(true);
});

test('säger man inget blir det som förut: ingenting skickas och rummen frågas om', async ({ page }) => {
  let sent = 0;
  await page.route('**/functions/v1/read-plan-names', (route) => {
    sent++;
    return route.fulfill({ json: { names: [] } });
  });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum-utan-text.pdf');
  await expect(page.getByTestId('vector-import-ai-names')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  expect(sent).toBe(0);
});
