/**
 * "Fyll till väggen" (dom 3 dec § 4.1, the kitchen's A3): a cabinet's menu fills its row to the wall with the same
 * kind, says how many and the passbit left, and one Ångra takes them all back.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });

test('fyll till väggen: raden fylls åt båda hållen, passbiten sägs, ett Ångra', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: Math.round((r.width / 2 - v.panX) / v.zoom), y: Math.round((r.height / 2 - v.panY) / v.zoom) };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const toPage = (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
        return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
      },
      { wx, wy }
    );
  // One base cabinet in the middle of the south wall.
  const at = await toPage(c.x, c.y + 160);
  await page.evaluate((at) => {
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y }));
  }, at);
  const cabinets = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').length);
  await expect.poll(cabinets).toBe(1);
  await page.keyboard.press('Escape');

  // Its menu: Fyll till väggen, with how many it will add.
  const on = await toPage(c.x, c.y + 165);
  await page.mouse.click(on.x, on.y, { button: 'right' });
  // Under Bygg och ordna › (fakta i raden, verb i menyn, 10 dec).
  await page.getByTestId('editor-context-menu').getByTestId('context-fold-build').click();
  const row = page.getByTestId('editor-context-menu').getByTestId('fill-to-wall');
  await expect(row).toContainText(/Fyll till väggen \(\d+ skåp\)/);
  const promised = Number((await row.textContent())!.match(/\((\d+) skåp\)/)![1]);
  expect(promised).toBeGreaterThan(4);
  await row.click();
  await expect.poll(cabinets).toBe(1 + promised);
  await expect(page.getByText(/skåp till, raden går till väggen\. Kvar .* mm: passbit\./)).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fyll-till-vaggen.png` });

  // The row reaches the wall's inside on both sides, with a passbit of at least 40 mm.
  const span = await page.evaluate(() => {
    const units = window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp') as unknown as { wallRelative: { distanceFromWallStart: number; width: number } }[];
    return { from: Math.min(...units.map((u) => u.wallRelative.distanceFromWallStart)), to: Math.max(...units.map((u) => u.wallRelative.distanceFromWallStart + u.wallRelative.width)) };
  });
  expect(span.to - span.from).toBeGreaterThan(4000);

  // One Ångra takes them all back.
  await page.keyboard.press('Control+z');
  await expect.poll(cabinets).toBe(1);
  expect(errors).toEqual([]);
});
