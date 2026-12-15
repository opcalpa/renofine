/**
 * Bänkskivans Bredd och Djup i 3D (dom 3 dec § 2.2–3): a click on the worktop shows its row with Bredd and Djup. A
 * typed Bredd goes to the free end and the row says where; under the cabinets it does not go, and the row says why.
 * Djup becomes the overhang at the front. The right edge is dragged. ⌘C gives a loose board, ⌘V puts it down.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Worktop = { length: number; depth: number };
const scene = <T,>(page: Page, method: string, arg?: string) =>
  page.evaluate(([m, a]) => (window as unknown as { __rf3dScene?: Record<string, (x?: string) => unknown> }).__rf3dScene?.[m]?.(a) ?? null, [method, arg] as const) as Promise<T | null>;

test('3D: bänkskivans Bredd och Djup skrivs och dras, raden säger vart; ⌘C ger en lös skiva', async ({ page }) => {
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
  // One base cabinet in the middle of the south wall: both ends free.
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y + 160) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').length)).toBe(1);
  const cab = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => (s as { name?: string }).name === 'Underskåp')!.id);
  const mid = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { coordinates: { x1: number; y1: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, maxZ: Math.max(...ys) };
  });
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene<{ worktops: number }>(page, 'counts').then((x) => x?.worktops ?? 0), { timeout: 60000 }).toBe(1);
  const worktop = async () => (await scene<Worktop[]>(page, 'worktops'))![0];
  expect(await worktop()).toMatchObject({ length: 600, depth: 620 });

  // From above, a click on the worktop: its row with Bredd and Djup.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 9000, m.z + 1], [m.x, 0, m.z]), mid);
  const canvas = page.locator('canvas').last();
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const top = await scene<{ x: number; y: number }>(page, 'screenOf', cab);
    await page.mouse.click(box.x + top!.x, box.y + top!.y);
    await expect(page.getByTestId('3d-worktop-row')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('3d-worktop-width')).toContainText('600');

  // Bredd typed: to the free end, and the row says where.
  await page.getByTestId('3d-worktop-width').dblclick();
  await page.getByTestId('3d-worktop-width-input').fill('800');
  await page.getByTestId('3d-worktop-width-input').press('Enter');
  await expect.poll(async () => (await worktop()).length).toBe(800);
  await expect(page.getByTestId('3d-worktop-note')).toContainText('Sticker ut 200 åt höger');

  // Under the cabinets it does not go.
  await page.getByTestId('3d-worktop-width').dblclick();
  await page.getByTestId('3d-worktop-width-input').fill('500');
  await page.getByTestId('3d-worktop-width-input').press('Enter');
  await expect(page.getByTestId('3d-worktop-note')).toContainText('600 är minst');
  expect((await worktop()).length).toBe(800);

  // Djup becomes the overhang at the front.
  await page.getByTestId('3d-worktop-depth').dblclick();
  await page.getByTestId('3d-worktop-depth-input').fill('700');
  await page.getByTestId('3d-worktop-depth-input').press('Enter');
  await expect.poll(async () => (await worktop()).depth).toBe(700);

  // Seen from the room, as one stands at the counter: the right edge dragged further right, the slab grows there.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 2000, m.maxZ - 2200], [m.x, 900, m.maxZ - 300]), mid);
  await page.waitForTimeout(500);
  const grip = (await page.getByTestId('3d-worktop-grip-right').boundingBox())!;
  const left = (await page.getByTestId('3d-worktop-grip-left').boundingBox())!;
  const dir = Math.sign(grip.x - left.x) || 1;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(grip.x + grip.width / 2 + dir * i * 6, grip.y + grip.height / 2);
  await page.mouse.up();
  await expect.poll(async () => (await worktop()).length).toBeGreaterThan(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bankskiva-matt.png` });

  // ⌘C on the worktop: a loose board; ⌘V puts it down beside it.
  const before = (await scene<{ objects: number }>(page, 'counts'))!.objects;
  await page.keyboard.press('Meta+c');
  await expect(page.getByText('Kopierad som lös skiva')).toBeVisible();
  await page.keyboard.press('Meta+v');
  await expect.poll(async () => (await scene<{ objects: number }>(page, 'counts'))!.objects).toBe(before + 1);

  expect(errors).toEqual([]);
});
