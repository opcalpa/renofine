/**
 * A folder of drawings in "Ladda upp en ritning" (drawings-folder-builds-the-twin):
 * ONE list of what each sheet is and adds, the base first, the ones that do not
 * belong grey with their reason, ONE button; then the sheets go in one at a
 * time through the same dialog as a single drawing, and Lager says what each gave.
 *
 * The "folder": vektorplan-grund.pdf (the plan without floor hatch,
 * make-vector-plan-pdf.mjs --no-floor), vektorplan-tre-rum.pdf (the same plan
 * with herringbone in SOVRUM and a grey tone in KÖK: its flooring sheet) and a
 * broker's picture (a picture, said and left out). Runs as a guest on the demo.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.SHOTS_DIR;

test('a folder: the list says the base and what the floor sheet adds, the base goes in first, then the floor sheet, and Lager says what each gave', async ({ page }) => {
  test.setTimeout(180000);
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles([
    'e2e/fixtures/vektorplan-tre-rum.pdf',
    'e2e/fixtures/maklarbild-tre-rum.png',
    'e2e/fixtures/vektorplan-grund.pdf',
  ]);

  const folder = page.getByTestId('folder-import-dialog');
  const rows = folder.getByTestId('folder-import-sheet');
  await expect(rows).toHaveCount(3, { timeout: 60000 });
  // The base first whatever order the files came in, then the floor sheet, the picture last and grey.
  await expect(rows.nth(0)).toContainText('vektorplan-grund');
  await expect(rows.nth(0)).toContainText('grunden');
  await expect(rows.nth(1)).toContainText('vektorplan-tre-rum');
  await expect(rows.nth(1)).toContainText(/golv i \d av 4 rum/);
  await expect(rows.nth(2)).toContainText('en bild');
  await expect(rows.nth(2)).toHaveAttribute('data-goes-in', 'false');
  if (SHOTS) await folder.screenshot({ path: `${SHOTS}/A-3-mappen-listan-efter.png` });
  // ONE primary button, and it is the one that starts.
  const primary = folder.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText('Lägg in grunden först');
  await primary.click();
  await expect(folder).toBeHidden();

  // Sheet 1: the base, through the plan dialog as always.
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(page.getByTestId('vector-import-name')).toContainText('Blad 1 av 2', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('4 rum', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();

  // Sheet 2: the floor sheet, laid on the base; its first line says what it adds.
  await expect(page.getByTestId('vector-import-name')).toContainText('Blad 2 av 2', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText(/Den passar planen du har: golv i \d rum/, { timeout: 30000 });
  // The folder already said it is a layer of the base: no "ny version?" question.
  await expect(dialog.getByText('Är det en ny version')).toHaveCount(0);
  if (SHOTS) await dialog.screenshot({ path: `${SHOTS}/A-5-passar-planen-efter.png` });
  await page.getByTestId('vector-import-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });

  // No plan twice: one set of walls and rooms.
  const shapes = await page.evaluate(() => window.__rfEditorDebug?.getShapes() ?? []);
  expect(shapes.filter((s) => s.type === 'room')).toHaveLength(4);

  // Lager (newest first, as always): the floor sheet's row says what it gave, the base is marked, the
  // picture grey with why, "Lägg till blad" last.
  const layers = page.getByTestId('layers-panel');
  if (!(await layers.getByTestId('layers-list').isVisible())) await layers.getByTestId('layers-toggle').click();
  const imported = layers.getByTestId('imported-drawing');
  await expect(imported).toHaveCount(2);
  await expect(imported.nth(0)).toContainText('vektorplan-tre-rum');
  await expect(imported.nth(0)).toContainText(/golv i \d av 4 rum/);
  await expect(imported.nth(1)).toHaveAttribute('data-base', 'true');
  await expect(imported.nth(1)).toContainText('vektorplan-grund');
  await expect(imported.nth(1)).toContainText('grunden · 4 rum');
  await expect(layers.getByTestId('imported-drawing-left-out')).toContainText('en bild');
  await expect(layers.getByTestId('layers-add-sheet')).toBeVisible();
  if (SHOTS) await layers.screenshot({ path: `${SHOTS}/A-4-lager-raderna-efter.png` });
  // "Lägg till blad" opens the same door.
  await layers.getByTestId('layers-add-sheet').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible();
});
