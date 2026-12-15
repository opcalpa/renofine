/**
 * Carl 30 nov: "taklampor ... olika typiska modeller och för pendlar" and "ett innerfönster med armerat glas mellan
 * hall och kök". A window gets Glas: Armerat in its panel, a pendant gets its Modell; both stand in 3D.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 150_000 });

test('armerat glas i fönstret och pendlar i olika modeller, i 3D', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // A window in the far wall, set to wired glass through its panel.
  const win = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const north = d.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y - 200)) < 0.5 && Math.abs((s.coordinates as { y2: number }).y2 - (c.y - 200)) < 0.5)!;
    return (d.execute('opening.add', { wallId: north.id, t: 0.5, kind: 'window', widthMM: 1200 }) as { id: string }).id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), win);
  await page.getByRole('button', { name: 'Detaljer' }).click();
  await page.getByTestId('row-opening-glass-toggle').click();
  await page.getByTestId('opening-glass-wired').click();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata as { glass?: string } | undefined)?.glass, win)).toBe('wired');
  await page.keyboard.press('Escape');

  // Three pendants: a globe, a dome and a drum.
  for (const [dx, shade] of [[-120, 'globe'], [0, 'dome'], [120, 'drum']] as const) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'pendant_lamp');
      const at = { clientX: rect.left + (c.x + (dx as number)) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
    await page.keyboard.press('Escape');
    const lamp = await page.evaluate(() => {
      const all = (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string; lampShade?: string } }[]).filter((s) => s.metadata?.unifiedObjectId === 'pendant_lamp');
      return all.find((s) => !s.metadata?.lampShade)!.id;
    });
    await page.evaluate((id) => window.__rfEditorDebug!.select([id]), lamp);
    await page.getByRole('button', { name: 'Detaljer' }).click();
    await page.getByTestId('row-object-lamp-shade-toggle').click();
    await page.getByTestId(`object-lamp-shade-${shade}`).click();
    await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata as { lampShade?: string }).lampShade, lamp)).toBe(shade);
    await page.keyboard.press('Escape');
  }

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 60000 }).toBe(3);
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await page.evaluate((c) => {
    void c;
    const look = (window as unknown as { __rf3d: { look: (a: number[], b: number[]) => void } }).__rf3d;
    const t = (window as unknown as { __rf3dScene: { target: () => number[] } }).__rf3dScene.target();
    look.look([t[0], 1500, t[2] + 1900], [t[0], 1700, t[2] - 2000]);
  }, c);
  await page.waitForTimeout(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lamps-glass-3d.png` });
  expect(errors).toEqual([]);
});
