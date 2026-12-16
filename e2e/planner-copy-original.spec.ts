/**
 * The original behind a copy, and "Tidigare" on what is selected (Carl 16 dec). An opening widened in a copied drawing
 * shows its original as a dashed ghost with its measure, in the plan and in 3D, and "Som i originalet" under Tidigare
 * puts it back alone. A door changed among other changes goes back to an earlier width, alone.
 * Unit laws: tests/unit/originalParts.test.ts, tests/unit/earlier.test.ts.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

type Shape = { id: string; type: string; thicknessMM?: number; parentWallId?: string; positionOnWall?: number; metadata?: Record<string, unknown>; coordinates: { x1: number; y1: number; x2: number; y2: number } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

/** A home of two rooms with a 900 door between them, copied beside itself; the copy's door widened to 2 400. */
async function copiedHomeWithWideDoor(page: Page) {
  await openDemoPlanner(page, { blank: true });
  return page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (d.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    const mm = (x: number, y: number) => ({ x: c.x + x * ppm, y: c.y + y * ppm });
    d.execute('wall.draw', { points: [mm(-6000, -2000), mm(0, -2000), mm(0, 2000), mm(-6000, 2000), mm(-6000, -2000)] });
    d.execute('wall.draw', { points: [mm(-3000, -2000), mm(-3000, 2000)] });
    const all = () => d.getShapes() as unknown as Shape[];
    const middle = all().find((s) => s.type === 'wall' && Math.abs(s.coordinates.x1 - s.coordinates.x2) < 1)!;
    const door = d.execute('opening.add', { wallId: middle.id, kind: 'door', t: 0.5, widthMM: 900 }) as { id: string };
    const copies = d.execute('selection.duplicate', { ids: all().map((s) => s.id) }) as string[];
    const copyDoor = all().find((s) => copies.includes(s.id) && s.metadata?.copiedFrom === door.id)!;
    d.execute('opening.setWidth', { id: copyDoor.id, widthMM: 2400 });
    return { door: door.id, copyDoor: copyDoor.id };
  });
}

/** Where on the screen an opening's middle is. */
const openingOnScreen = (page: Page, id: string) =>
  page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const all = d.getShapes() as unknown as Shape[];
    const o = all.find((s) => s.id === id)!;
    const w = all.find((s) => s.id === o.parentWallId)!.coordinates;
    const t = o.positionOnWall ?? 0.5;
    return { x: r.left + (w.x1 + (w.x2 - w.x1) * t) * v.zoom + v.panX, y: r.top + (w.y1 + (w.y2 - w.y1) * t) * v.zoom + v.panY };
  }, id);

const widthOf = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id)!.metadata?.widthMM;

test('a widened opening in a copy shows the original and goes back alone, in the plan and in 3D', async ({ page }) => {
  const { door, copyDoor } = await copiedHomeWithWideDoor(page);
  // The copy in view, the door in the middle.
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const all = d.getShapes() as unknown as Shape[];
    const o = all.find((s) => s.id === id)!;
    const w = all.find((s) => s.id === o.parentWallId)!.coordinates;
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const zoom = d.getView().zoom * 1.6;
    d.setView({ zoom, panX: r.width / 2 - ((w.x1 + w.x2) / 2) * zoom, panY: r.height / 2 - ((w.y1 + w.y2) / 2) * zoom });
    d.select([id]);
  }, copyDoor);

  const at = await openingOnScreen(page, copyDoor);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  // A short list under Tidigare stands open: the door's earlier width, and last the original.
  await expect(page.getByTestId('earlier-open')).toHaveAttribute('aria-expanded', 'true');
  const row = page.getByTestId('original-state');
  await expect(row).toContainText('900');
  // Looking changes nothing; going back is the button under the row that is shown.
  await row.click();
  expect(await widthOf(page, copyDoor)).toBe(2400);
  await page.screenshot({ path: 'test-results/copy-original-plan.png' });
  await page.getByTestId('original-state-back').click();
  await expect.poll(() => widthOf(page, copyDoor)).toBe(900);
  expect(await widthOf(page, door)).toBe(900);
  await expect(page.getByTestId('original-state')).toHaveCount(0);

  // Ångra gives the wide door back; in 3D its original stands dashed in the wall with the same measure.
  await page.keyboard.press('Meta+z');
  await expect.poll(() => widthOf(page, copyDoor)).toBe(2400);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), copyDoor);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect(page.getByTestId('original-ghost-3d')).toContainText('900 × 2 100 mm', { timeout: 90000 });
  await page.screenshot({ path: 'test-results/copy-original-3d.png' });
});

test('Tidigare puts one door back to an earlier width; what else changed stays', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { door, wall } = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (d.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    const mm = (x: number, y: number) => ({ x: c.x + x * ppm, y: c.y + y * ppm });
    d.execute('wall.draw', { points: [mm(-3000, -2000), mm(3000, -2000), mm(3000, 2000), mm(-3000, 2000), mm(-3000, -2000)] });
    const all = () => d.getShapes() as unknown as Shape[];
    const top = all().find((s) => s.type === 'wall' && Math.abs(s.coordinates.y1 - s.coordinates.y2) < 1 && s.coordinates.y1 < c.y)!;
    const right = all().find((s) => s.type === 'wall' && Math.abs(s.coordinates.x1 - s.coordinates.x2) < 1 && s.coordinates.x1 > c.x)!;
    const door = d.execute('opening.add', { wallId: top.id, kind: 'door', t: 0.5, widthMM: 900 }) as { id: string };
    d.execute('opening.setWidth', { id: door.id, widthMM: 1200 });
    d.execute('shape.update', { id: right.id, updates: { thicknessMM: 250 } });
    d.execute('opening.setWidth', { id: door.id, widthMM: 2400 });
    d.select([door.id]);
    return { door: door.id, wall: right.id };
  });
  const at = await openingOnScreen(page, door);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(page.getByTestId('earlier-open')).toHaveAttribute('aria-expanded', 'true');
  const steps = page.getByTestId('earlier-step');
  await expect(steps).toHaveCount(2);
  await expect(steps.nth(0)).toContainText('1 200 × 2 100 mm');
  await expect(steps.nth(1)).toContainText('900 × 2 100 mm');
  // A click looks: the ghost stays when the menu is gone, and the door is as it was (Carl 16 dec: "bara titta och jämföra").
  await steps.nth(1).click();
  await expect(steps.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await widthOf(page, door)).toBe(2400);
  await page.screenshot({ path: 'test-results/earlier-plan.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('earlier-open')).toHaveCount(0);
  // Esc closed the menu and left the door selected, so the dashed lines are still there.
  await page.screenshot({ path: 'test-results/earlier-plan-kept.png' });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect(page.getByTestId('original-ghost-3d')).toContainText('900 × 2 100 mm', { timeout: 90000 });
  await page.screenshot({ path: 'test-results/earlier-3d-kept.png' });
  // The door let go of: the ghost goes with it.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('original-ghost-3d')).toHaveCount(0);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();

  // Going back is its own button.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), door);
  const again = await openingOnScreen(page, door);
  await page.mouse.click(again.x, again.y, { button: 'right' });
  await steps.nth(1).click();
  await page.getByTestId('earlier-step-back').click();
  await expect.poll(() => widthOf(page, door)).toBe(900);
  expect((await shapes(page)).find((s) => s.id === wall)!).toMatchObject({ thicknessMM: 250 });
  await page.keyboard.press('Meta+z');
  await expect.poll(() => widthOf(page, door)).toBe(2400);

  // The same list from the door's details panel (Carl 16 dec: "borde inte versionshistorik finnas på detaljpanelen?").
  await page.mouse.dblclick(again.x, again.y);
  // Ångra's arrow in the panel's header, with how many states; it opens the list over the panel.
  await expect(page.getByTestId('details-earlier-open')).toContainText('2');
  await page.getByTestId('details-earlier-open').click();
  const inPanel = page.getByTestId('details-earlier').getByTestId('earlier-step');
  await expect(inPanel.filter({ hasText: '900 × 2 100 mm' })).toHaveCount(1);
  await inPanel.filter({ hasText: '900 × 2 100 mm' }).click();
  expect(await widthOf(page, door)).toBe(2400);
  await page.screenshot({ path: 'test-results/earlier-panel.png' });
  await page.getByTestId('details-earlier').getByTestId('earlier-step-back').click();
  await expect.poll(() => widthOf(page, door)).toBe(900);
});
