/**
 * Two shelves selected in 3D: the free gap between them, face to face, with its figure; typing it moves the one picked
 * last (Carl 10 dec: "hur kan jag snabbt mäta avståndet mellan hyllplanen?"). The plan's row shows the same figure.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

test('3D: två hyllplan, 312 mm fritt mellan dem, skriv 300 så flyttas det senast markerade', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  for (const dx of [-60, 60]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  await page.keyboard.press('Escape');
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const boards = (d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box');
    boards.forEach((b, i) => {
      d.execute('shape.update', { id: b.id, updates: { metadata: { ...b.metadata, customWidthMM: 600, customDepthMM: 400, elevationHeight: 18, elevationBottom: i === 0 ? 470 : 800 } } });
      d.execute('object.moveTo', { id: b.id, center: { x: c.x, y: c.y }, rotation: 0 });
    });
    return boards.map((b) => b.id);
  }, c);
  expect(ids).toHaveLength(2);
  // Upper first, lower last: the lower one moves.
  await page.evaluate((x) => window.__rfEditorDebug!.select([x[1], x[0]]), ids);
  await expect(page.getByTestId('pair-gap')).toHaveValue('312');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  const figure = page.getByTestId('3d-pair-gap');
  await expect(figure).toHaveText('312', { timeout: 30000 });
  await page.screenshot({ path: test.info().outputPath('pair-gap-3d.png') });
  await figure.click();
  const input = page.getByTestId('3d-pair-gap-input');
  await input.fill('300');
  await input.press('Enter');
  await expect(figure).toHaveText('300');
  const bottoms = await page.evaluate((x) => {
    const s = (window as unknown as { __rf3dScene: { shape: (id: string) => { metadata?: Record<string, number> } | null } }).__rf3dScene;
    return x.map((id) => s.shape(id)?.metadata?.elevationBottom);
  }, ids);
  expect(bottoms).toEqual([482, 800]);
});
