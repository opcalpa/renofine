/**
 * En dörr in (import-one-door-ask-and-suggest fas 1): "Ladda upp en ritning"
 * says what the file is. A plan becomes walls and rooms; a wall elevation
 * picked on the PLAN finds the wall it fits and opens it with the sheet
 * already read; a picture inside a PDF lies down as a layer with its next
 * steps offered.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, countShapes } from './lib/demoPlanner';

interface Shape {
  type: string;
  metadata?: { unifiedObjectId?: string; source?: string };
}

const SHOTS = process.env.RF_SHOTS;

test('en ritning in: planen först, sedan väggvyn från planen landar på rätt vägg', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });

  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader).toContainText('Planritning', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('Det här är en planritning i 1:50 med 4 rum');
  await page.getByTestId('vector-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 15000 });

  // The same button, a wall elevation this time.
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  await expect(reader).toContainText('Väggvyer', { timeout: 30000 });
  const view = page.getByTestId('elevation-sheet-view');
  await expect(view).toHaveCount(1);
  await expect(view).toContainText('3 500 mm bred');
  await expect(view).toContainText('Passar väggen åt norr i SOVRUM');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-elevation.png` });

  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('elevation-sheet-open').click();
  // The wall opens with the sheet already read: no second file question.
  const dialog = page.getByTestId('elevation-import-dialog');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await expect(dialog).toContainText('4 överskåp');
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();
  const cabinets = () =>
    page.evaluate(() =>
      ((window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as Shape[]).filter((s) => s.metadata?.source === 'vector-pdf-elevation').length
    );
  expect(await cabinets()).toBe(8);

  // Koppla före skapa: the same wall view again updates the eight, it does not add eight more.
  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();
  expect(await cabinets()).toBe(8);

  // Back on the plan: Visning lists the imports, and one takes out only what it added.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-elevation-objects]')).toBeHidden({ timeout: 10000 });
  await page.getByTestId('view-settings-trigger').click();
  const listed = page.getByTestId('imported-drawing');
  await expect(listed).toHaveCount(2);
  await expect(listed.first()).toContainText('vaggvy-kok.pdf');
  await expect(listed.nth(1)).toContainText('vektorplan-tre-rum.pdf');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-imports.png` });
  const walls = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length);
  await listed.first().getByTestId('imported-drawing-remove').click();
  await expect.poll(cabinets).toBe(0);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length)).toBe(walls);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(cabinets).toBe(8);
});

test('en bild i en PDF blir underlag och nästa steg erbjuds på bilden', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  // A guest cannot store files; here storage says yes, so the flow itself is what is tested.
  await page.route('**/storage/v1/object/**', (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"Key":"project-files/x.png"}' }) : route.continue()
  );
  const before = await countShapes(page, 'image');
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/tvasidig-ritning.pdf');
  await page.getByTestId('underlay-page-1').click();
  await expect(page.getByTestId('layer-next-steps')).toBeVisible({ timeout: 30000 });
  await expect.poll(async () => countShapes(page, 'image'), { timeout: 15000 }).toBe(before + 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-picture.png` });
  await page.getByTestId('layer-step-trace').click();
  await expect(page.getByTestId('trace-layer-panel')).toBeVisible({ timeout: 20000 });
});
