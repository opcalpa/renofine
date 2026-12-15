/**
 * Exact measures where the thing stands (Carl 1 dec: "dubbelklicka på mått och ändra exakta mått manuellt på skivor,
 * stångar och allt custom made, precis som ändra dimensioner på väggar"): a double-click on a board's size in the plan
 * and in 3D opens three fields; Enter keeps them, one undo takes them back.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type Shape = { id: string; metadata?: Record<string, unknown> };
const meta = (page: Page, id: string) => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.id === id)!.metadata!, id);

test('skivans mått skrivs in med ett dubbelklick, i planen och i 3D', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1 }));
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom, left: r.left, top: r.top };
  });
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'custom_box');
    const at = { clientX: c.left + c.x * v.zoom + v.panX, clientY: c.top + c.y * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await page.keyboard.press('Escape');
  const id = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.metadata?.unifiedObjectId === 'custom_box')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);

  // The plan: a double-click on the size written in the board's middle (where the view has settled).
  const mid = () => page.evaluate((id) => {
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.id === id)!;
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    // The size is the second line of the label, a little below the middle.
    return { x: r.left + (s.metadata!.placementX as number) * v.zoom + v.panX, y: r.top + (s.metadata!.placementY as number) * v.zoom + v.panY + 7 };
  }, id);
  await expect(async () => {
    const at = await mid();
    await page.mouse.dblclick(at.x, at.y);
    await expect(page.getByTestId('object-size-fields')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20000 });
  const fields = page.getByTestId('object-size-fields');
  await expect(fields).toBeVisible();
  await page.getByTestId('object-size-width').fill('1234');
  await page.getByTestId('object-size-height').fill('18');
  await page.getByTestId('object-size-height').press('Enter');
  await expect(fields).toBeHidden();
  await expect.poll(async () => (await meta(page, id)).customWidthMM).toBe(1234);
  expect((await meta(page, id)).elevationHeight).toBe(18);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await meta(page, id)).customWidthMM).not.toBe(1234);

  // The row at the click takes a board's 19 mm too (Carl 1 dec: "varför kan jag inte spara en skiva som 19mm").
  await page.getByTestId('object-depth').fill('19');
  await page.getByTestId('object-depth').press('Enter');
  await expect.poll(async () => (await meta(page, id)).customDepthMM).toBe(19);

  // 3D: the size under the name, a double-click, the same fields.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  const size = page.getByTestId('3d-selection-size');
  await expect(size).toBeVisible({ timeout: 30000 });
  await size.click();
  await expect(fields).toBeVisible();
  await page.getByTestId('object-size-depth').fill('333');
  await page.getByTestId('object-size-depth').press('Enter');
  const depth3d = () => page.evaluate((id) => (window as unknown as { __rf3dScene: { sizeOf: (i: string) => { depth: number } } }).__rf3dScene.sizeOf(id).depth, id);
  await expect.poll(async () => Math.round(await depth3d())).toBe(333);
  await expect(size).toContainText('333');
});
