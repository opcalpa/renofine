/**
 * Hörnspisen med rak hörna (dom 12 dec § 1b, Carl 12 dec): a corner fireplace's Front row picks Sned or Rak hörna.
 * Rak hörna makes it a square block whose opening wraps round its outer corner. The geometry is held by
 * tests/unit/fireplaceForm.test.ts; this walks the row a user clicks and takes the plan and 3D for the eye.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Shape = { id: string; metadata?: { unifiedObjectId?: string; placementX?: number; placementY?: number; fireplace?: { front?: string } } };

const fireplace = (page: Page) =>
  page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.metadata?.unifiedObjectId?.startsWith('structure_fireplace')) ?? null
  );

test('hörnspisen får Front Rak hörna: ett fyrkantigt block med öppningen runt hörnet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 150,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Dropped against the top wall, then made a corner fireplace with the row Form (the corner snap has its own tests).
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'structure_fireplace');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y - 175) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await expect.poll(() => fireplace(page)).not.toBeNull();
  await page.keyboard.press('Escape');
  const at2d = async () => {
    const p = (await fireplace(page))!;
    return page.evaluate((p) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
      return { x: r.left + p.x * v.zoom + v.panX, y: r.top + p.y * v.zoom + v.panY };
    }, { x: p.metadata!.placementX!, y: p.metadata!.placementY! });
  };
  const onScreen = await at2d();
  await page.mouse.dblclick(onScreen.x - 45, onScreen.y + 5);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-object-fireplace-front')).toHaveCount(0);
  await page.getByTestId('row-object-fireplace-form-toggle').click();
  await page.getByTestId('fireplace-form-corner').click();
  await expect.poll(async () => (await fireplace(page))?.metadata?.unifiedObjectId).toBe('structure_fireplace_corner');
  const placed = (await fireplace(page))!;
  await expect(page.getByTestId('row-object-fireplace-front-value')).toContainText('Sned');
  await page.getByTestId('row-object-fireplace-front-toggle').click();
  await page.getByTestId('fireplace-front-square').click();
  await expect.poll(async () => (await fireplace(page))?.metadata?.fireplace?.front).toBe('square');
  await expect(page.getByTestId('row-object-fireplace-front-value')).toContainText('Rak hörna');
  await page.screenshot({ path: 'test-results/fireplace-square-details.png' });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'test-results/fireplace-square-plan.png' });

  const px = await page.evaluate(() => window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const at = { x: placed.metadata!.placementX! / px, z: placed.metadata!.placementY! / px };
  await page.waitForFunction(() => !!(window as unknown as { __rf3d?: Look }).__rf3d);
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x + 2200, 1500, m.z + 2400], [m.x, 500, m.z]), at);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/fireplace-square-3d.png' });
});
