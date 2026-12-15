/**
 * "Dela" på bänkskivan i 3D (Carl 11 dec): saxen i skivans rad visar var den kan delas, vid skåpkanterna under den;
 * ett klick på "Dela här" ger två skivor, och "Slå ihop här" gör dem till en igen. Ångra tar tillbaka delningen.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Worktop = { length: number };
const scene = <T,>(page: Page, method: string, arg?: string) =>
  page.evaluate(([m, a]) => (window as unknown as { __rf3dScene?: Record<string, (x?: string) => unknown> }).__rf3dScene?.[m]?.(a) ?? null, [method, arg] as const) as Promise<T | null>;

test('3D: bänkskivan delas vid en skåpkant och slås ihop igen', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  // Three base cabinets side by side on the south wall: one worktop over all three.
  const px = await page.evaluate(() => window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1);
  for (const dx of [-600, 0, 600]) {
    await page.evaluate(([c, dx, px]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: rect.left + (c.x + dx * px) * v.zoom + v.panX, clientY: rect.top + (c.y + 160) * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx, px] as const);
  }
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').length)).toBe(3);
  const cabs = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id)
  );
  const mid = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { coordinates: { x1: number; y1: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, maxZ: Math.max(...ys) };
  });
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  const lengths = async () => ((await scene<Worktop[]>(page, 'worktops')) ?? []).map((w) => Math.round(w.length)).sort((a, b) => a - b);
  await expect.poll(lengths, { timeout: 60000 }).toEqual([1800]);

  // Seen from the room as one stands at the counter: a click on the worktop shows its row, with Dela in it.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 2200, m.maxZ - 2600], [m.x, 900, m.maxZ - 300]), mid);
  const canvas = page.locator('canvas').last();
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const top = await scene<{ x: number; y: number }>(page, 'screenOf', cabs[1]);
    await page.mouse.click(box.x + top!.x, box.y + top!.y);
    await expect(page.getByTestId('3d-worktop-row')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });

  await page.getByTestId('3d-worktop-split').click();
  await expect(page.getByTestId('3d-worktop-note')).toContainText('där skarven ska vara');
  const cuts = page.locator('[data-testid^="3d-worktop-cut-"]');
  await expect(cuts).toHaveCount(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bankskiva-dela.png` });

  // The cut furthest to the left on screen: a short piece and a long one.
  const boxes = await Promise.all((await cuts.all()).map(async (l) => ({ l, x: (await l.boundingBox())!.x })));
  boxes.sort((a, b) => a.x - b.x);
  await boxes[0].l.click();
  await expect.poll(lengths).toEqual([600, 1200]);
  await expect(page.getByText(/Två skivor: (600 och 1\s200|1\s200 och 600) mm/)).toBeVisible();

  // Ångra: one top again.
  await page.keyboard.press('Meta+z');
  await expect.poll(lengths).toEqual([1800]);
  await page.keyboard.press('Meta+Shift+z');
  await expect.poll(lengths).toEqual([600, 1200]);

  // Slå ihop: the piece still selected shows the joint, a click takes it away.
  await expect(page.getByTestId('3d-worktop-row')).toBeVisible();
  await page.getByTestId('3d-worktop-split').click();
  const join = page.locator('[data-testid^="3d-worktop-join-"]');
  await expect(join).toHaveCount(1);
  await join.click();
  await expect.poll(lengths).toEqual([1800]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bankskiva-ihop.png` });

  expect(errors).toEqual([]);
});
