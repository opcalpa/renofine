/**
 * Möbelvyn (beslut 2 dec kväll, Carl: "varför ser jag bakväggen på denna möbel?"): a shelf on the wall is shown
 * alone, the wall it hangs on is only a line on the floor; the shelf keeps its height on it.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

test('möbelvyn: hyllan på väggen syns ensam, väggen är bara en linje på golvet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Förråd');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'board_shelf');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y - 185) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await page.keyboard.press('Escape');
  const id = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).find((s) => s.metadata?.unifiedObjectId === 'board_shelf')!.id);
  const onWall = await page.evaluate((id) => !!window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.wallRelative, id);
  expect(onWall).toBe(true);

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await openSelectionMore(page, 'build');
  await page.getByTestId('show-only').click();
  await expect(page.getByTestId('isolation-bar')).toBeVisible({ timeout: 60000 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  type Scene = { counts: () => { objects: number; walls: number }; wallBodies: () => number };
  const counts = () => page.evaluate(() => { const s = (window as unknown as { __rf3dScene?: Scene }).__rf3dScene; return s ? { ...s.counts(), wallBodies: s.wallBodies() } : null; });
  // The wall is kept for the shelf's place, but drawn as no body.
  await expect.poll(counts, { timeout: 30000 }).toMatchObject({ objects: 1, walls: 1, wallBodies: 0 });
  if (process.env.SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS}/mobelvy-vagg.png` }); }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('isolation-bar')).toBeHidden();
  await expect.poll(counts).toMatchObject({ walls: 4, wallBodies: 4 });
  expect(errors).toEqual([]);
});
