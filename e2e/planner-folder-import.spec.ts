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
  if (!(await layers.getByTestId('layers-list').isVisible())) {
    // The filter menu: open it once (a second click closes it), then its first row.
    await expect(async () => {
      if (!(await page.getByTestId('layers-toggle').isVisible())) await page.getByTestId('sheet-picker').click();
      await expect(page.getByTestId('layers-toggle')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
    await page.getByTestId('layers-toggle').click();
  }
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

test('two copies of one wall view sheet: one goes in as the new version, the other is grey; a sheet stopped midway waits in Lager with "Lägg in"', async ({ page }) => {
  test.setTimeout(180000);
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  const fs = await import('node:fs');
  // Two wall views on one sheet (make-elevation-pdf.mjs --two), twice: Kitchen and Kitchen (1) in Jossi's folder.
  const kitchen = fs.readFileSync('e2e/fixtures/vaggvy-kok-tva-vyer.pdf');
  await page.getByTestId('underlay-picker-file').setInputFiles([
    { name: 'vektorplan-grund.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync('e2e/fixtures/vektorplan-grund.pdf') },
    { name: 'vaggvy-kok.pdf', mimeType: 'application/pdf', buffer: kitchen },
    { name: 'vaggvy-kok (1).pdf', mimeType: 'application/pdf', buffer: kitchen },
  ]);

  const folder = page.getByTestId('folder-import-dialog');
  const rows = folder.getByTestId('folder-import-sheet');
  await expect(rows).toHaveCount(3, { timeout: 60000 });
  // One copy goes in, said as a new version of the other; the other is grey with why.
  const newer = rows.filter({ hasText: 'ny version av vaggvy-kok' });
  await expect(newer).toHaveCount(1);
  await expect(newer).toHaveAttribute('data-goes-in', 'true');
  const older = rows.filter({ hasText: 'en äldre version av vaggvy-kok' });
  await expect(older).toHaveCount(1);
  await expect(older).toHaveAttribute('data-goes-in', 'false');
  if (SHOTS) await folder.screenshot({ path: `${SHOTS}/A-6-mappen-ny-version-efter.png` });
  await folder.locator('button.bg-primary').click();

  // The base goes in; the wall view sheet (Blad 2 av 2) is cancelled.
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(page.getByTestId('vector-import-name')).toContainText('Blad 1 av 2', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('4 rum', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  // The wall view sheet's views stand in the import's dock; closing it stops the sheet before any view went in.
  await expect(page.getByTestId('vector-import-name')).toContainText('Blad 2 av 2', { timeout: 30000 });
  await expect(page.getByTestId('elevation-sheet-view')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('vector-import-dialog-close').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });

  // Lager: the cancelled sheet stands as not laid in, with "Lägg in"; the base is not on that list.
  const layers = page.getByTestId('layers-panel');
  if (!(await layers.getByTestId('layers-list').isVisible())) {
    // The filter menu: open it once (a second click closes it), then its first row.
    await expect(async () => {
      if (!(await page.getByTestId('layers-toggle').isVisible())) await page.getByTestId('sheet-picker').click();
      await expect(page.getByTestId('layers-toggle')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
    await page.getByTestId('layers-toggle').click();
  }
  const leftOut = layers.getByTestId('imported-drawing-left-out');
  const notIn = leftOut.filter({ hasText: 'inte inlagt' });
  await expect(notIn).toHaveCount(1);
  await expect(notIn).toContainText('vaggvy-kok');
  await expect(leftOut.filter({ hasText: 'vektorplan-grund' })).toHaveCount(0);
  if (SHOTS) await layers.screenshot({ path: `${SHOTS}/A-7-lager-inte-inlagt-efter.png` });
  // "Lägg in" reads the same sheet again.
  await notIn.getByTestId('imported-drawing-lay-in').click();
  await expect(page.getByTestId('vector-import-name')).toContainText('vaggvy-kok', { timeout: 30000 });
});
