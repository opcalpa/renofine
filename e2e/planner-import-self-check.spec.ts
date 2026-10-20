/**
 * Självkontroll A (import-questions-on-canvas v2): after an import the plan
 * says what it can tell is wrong about itself, before the reader's questions.
 * Here a room labelled BASTU at 14 m² (a sauna is ~4): one row, the button
 * that fixes it first. (Furnishing outside every room is unit-tested: the PDF
 * reader already leaves boxes outside the rooms out.)
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

type Shape = { id: string; type: string; name?: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []) as unknown as Shape[]);

async function importChecked(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-kontroll.pdf');
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  const stages = page.getByTestId('import-stages-panel');
  for (let i = 0; i < 6 && (await stages.isVisible()); i++) {
    const primary = stages.locator('button.bg-primary').first();
    if (await primary.isVisible()) await primary.click();
    else await stages.getByRole('button').last().click();
    await page.waitForTimeout(200);
  }
}

test('ett rum långt större än sin sort blir en rad med knappen som rättar det först', async ({ page }) => {
  await importChecked(page);
  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toBeVisible({ timeout: 10000 });
  await expect(panel).toContainText('BASTU blev 14');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/self-check-room.png` });
  // The fix is the first button; the size being right is the other.
  await expect(panel.locator('button.rounded-full').first()).toHaveAttribute('data-testid', 'import-question-choice-reshape');
  await page.getByTestId('import-question-choice-fine').click();
  const sauna = (await shapes(page)).find((s) => s.type === 'room' && s.name === 'BASTU');
  expect(sauna?.metadata?.checked, 'settled, asked no more').toBe(true);

  await expect(panel).toBeHidden();
});

test('ser rummet rätt ut är det namnet som är fel: rätt namn i fältet byter namn och sort (blind granskning 20 okt)', async ({ page }) => {
  await importChecked(page);
  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toContainText('BASTU blev 14');
  await page.getByTestId('import-question-name').fill('Sovrum');
  await page.getByTestId('import-question-name').press('Enter');
  await expect(panel).toBeHidden();
  const room = (await shapes(page)).find((s) => s.type === 'room' && s.name === 'Sovrum');
  expect(room?.metadata?.roomType).toBe('bedroom');
});

test('Klar med formen utan att dra ett hörn avgör raden i stället för att fråga igen (blind granskning 20 okt)', async ({ page }) => {
  await importChecked(page);
  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toContainText('BASTU blev 14');
  await page.getByTestId('import-question-choice-reshape').click();
  await page.getByTestId('import-question-shape-done').click();
  await expect(panel).toBeHidden();
});
