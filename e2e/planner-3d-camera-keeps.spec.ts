/**
 * The camera keeps its place between views (Carl 2 dec: "kameravy perspektivet håller i sig så gott det går"):
 * 3D opens at the room picked in the plan, comes back to where it stood when nothing new was picked, and the
 * möbelvy (a filter on the same 3D) never moves it.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type V3 = [number, number, number];
type Cam = { from: V3; at: V3 | null };
const PPM = 0.1;

const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3d?: { camera: () => Cam } }).__rf3d?.camera() ?? null);
const look = (page: Page, from: V3, at: V3) =>
  page.evaluate(({ from, at }) => (window as unknown as { __rf3d: { look: (f: V3, a: V3) => void } }).__rf3d.look(from, at), { from, at });
const near = (a: number[], b: number[], tol: number) => a.every((v, i) => Math.abs(v - b[i]) < tol);
const walls3d = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { walls: number } } }).__rf3dScene?.counts().walls ?? 0);

async function room(page: Page, x0: number, x1: number, y0: number, y1: number, name: string) {
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 }],
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
}

const roomId = (page: Page, name: string) =>
  page.evaluate((n) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; type: string; name?: string }[]).find((s) => s.type === 'room' && s.name === n)!.id, name);

/** To the plan, once 3D is gone (it keeps its camera as it closes). */
async function toPlan(page: Page) {
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __rf3d?: unknown }).__rf3d)).toBe('undefined');
  await expect(page.locator('[data-testid="editor-v2-canvas"]')).toBeVisible();
}

async function open3d(page: Page) {
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => walls3d(page), { timeout: 30000 }).toBeGreaterThan(0);
  await expect.poll(() => camera(page).then((c) => c?.at ?? null), { timeout: 10000 }).not.toBeNull();
  await page.waitForTimeout(400);
}

test('3D öppnar vid rummet som är markerat i planen, kommer tillbaka dit det stod, och möbelvyn flyttar inte kameran', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await room(page, c.x - 700, c.x - 300, c.y - 200, c.y + 200, 'Sovrum');
  await room(page, c.x + 300, c.x + 700, c.y - 200, c.y + 200, 'Kök');
  const kitchenX = (c.x + 500) / PPM;
  const bedroomX = (c.x - 500) / PPM;

  // The kitchen picked in the plan: 3D looks at the kitchen, not the middle of the home.
  const kitchen = await roomId(page, 'Kök');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), kitchen);
  await open3d(page);
  const first = (await camera(page))!;
  expect(Math.abs(first.at![0] - kitchenX)).toBeLessThan(800);

  // Turned somewhere, to the plan and back with nothing new picked: it stands where it was.
  const from: V3 = [kitchenX + 3000, 2600, c.y / PPM + 4000];
  const at: V3 = [kitchenX, 900, c.y / PPM];
  await look(page, from, at);
  await toPlan(page);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(async () => { const k = await camera(page); return !!k && near(k.from, from, 50) && near(k.at!, at, 50); }, { timeout: 30000 }).toBe(true);

  // Something new picked in the plan: 3D goes to it.
  await toPlan(page);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), await roomId(page, 'Sovrum'));
  await open3d(page);
  expect(Math.abs((await camera(page))!.at![0] - bedroomX)).toBeLessThan(800);

  // The möbelvy is a filter: in and out, the camera stays where it is.
  await toPlan(page);
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'custom_box');
    const p = { clientX: rect.left + (c.x - 500) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...p }));
  }, c);
  await page.keyboard.press('Escape');
  const box = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).find((s) => s.metadata?.unifiedObjectId === 'custom_box')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), box);
  await openSelectionMore(page, 'build');
  await page.getByTestId('show-only').click();
  await expect(page.getByTestId('isolation-bar')).toBeVisible({ timeout: 60000 });
  await expect.poll(() => camera(page).then((k) => k?.at ?? null), { timeout: 30000 }).not.toBeNull();
  await page.waitForTimeout(600);
  const sketch: V3 = [bedroomX + 1500, 1400, c.y / PPM + 1800];
  const onBox: V3 = [bedroomX, 400, c.y / PPM];
  await look(page, sketch, onBox);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('isolation-bar')).toBeHidden();
  await page.waitForTimeout(800);
  const after = (await camera(page))!;
  expect(near(after.from, sketch, 50) && near(after.at!, onBox, 50)).toBe(true);
  expect(errors).toEqual([]);
});

test('dubbelklick på tomt rutnät flyttar inte kameran, dubbelklick på golvet centrerar dit (3D-ronden 8 dec, D5)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await room(page, c.x - 200, c.x + 200, c.y - 150, c.y + 150, 'Kök');
  await open3d(page);
  const mid: V3 = [c.x / PPM, 0, c.y / PPM];
  // Straight down from high up: the room in the middle of the screen, open grid round it.
  await look(page, [mid[0], 16000, mid[2] + 1], mid);
  await page.waitForTimeout(500);
  const before = (await camera(page))!;
  const canvas = (await page.locator('canvas').last().boundingBox())!;
  await page.mouse.dblclick(canvas.x + canvas.width * 0.7, canvas.y + canvas.height - 90);
  await page.waitForTimeout(500);
  expect(near((await camera(page))!.at!, before.at!, 1)).toBe(true);
  // On the floor a little off the middle: the view centres there.
  await page.mouse.dblclick(canvas.x + canvas.width / 2 + 60, canvas.y + canvas.height / 2);
  await expect.poll(async () => Math.abs((await camera(page))!.at![0] - before.at![0]), { timeout: 3000 }).toBeGreaterThan(100);
});
