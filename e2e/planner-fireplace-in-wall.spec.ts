/**
 * Spisen sitter i väggen (dom 12 dec § 1.2–1.3, S2): an open fireplace dropped against a wall goes 300 mm out into
 * the room, its depth is called "Går ut i rummet" where it is typed and where it is dragged in 3D, and typing a new
 * one moves only its front (the back stays on the wall). The firebox's hole in the wall is drawn by the plan and cut
 * by 3D; the screenshots are for the eye, the hole itself is held by tests/unit/fireplaceRecess.test.ts.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Shape = { id: string; type: string; rotation?: number; metadata?: { unifiedObjectId?: string; placementX?: number; placementY?: number; customDepthMM?: number } };

const fireplace = (page: Page) =>
  page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.metadata?.unifiedObjectId === 'structure_fireplace') ?? null);

test('spisen mot väggen går 300 ut, och "Går ut i rummet" flyttar bara framsidan', async ({ page }) => {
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

  // Dropped near the south wall: it stands with its back on the wall's face.
  const drop = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'structure_fireplace');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y + 175) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    return { x: at.clientX, y: at.clientY };
  }, c);
  await expect.poll(() => fireplace(page)).not.toBeNull();
  const px = await page.evaluate(() => window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1);
  const before = (await fireplace(page))!;
  // Its middle 75 + 150 from the wall's centre line: the back on the wall's face.
  const offWall = (sh: Shape) => Math.abs(sh.metadata!.placementY! / px - (c.y + 200) / px);
  expect(Math.abs(offWall(before) - 225)).toBeLessThan(5);
  await page.screenshot({ path: 'test-results/fireplace-plan.png' });

  // Objektdetaljer: Mått says the 300, and the depth is called what it is.
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(drop.x, drop.y - 5);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-object-size-value')).toContainText('1 200 × 300 ×');
  await page.getByTestId('row-object-size-toggle').click();
  await expect(page.getByText('Går ut i rummet')).toBeVisible();
  await page.getByTestId('object-details-depth').fill('500');
  await page.getByTestId('object-details-depth').press('Enter');
  await expect.poll(async () => (await fireplace(page))?.metadata?.customDepthMM).toBe(500);
  // The front moved, the back stayed on the wall: the middle moved 100 out into the room.
  const after = (await fireplace(page))!;
  expect(Math.abs(offWall(after) - 325)).toBeLessThan(5);
  await page.getByTestId('object-details-depth').fill('300');
  await page.getByTestId('object-details-depth').press('Enter');
  await expect.poll(async () => (await fireplace(page))?.metadata?.customDepthMM).toBe(300);
  await page.screenshot({ path: 'test-results/fireplace-details.png' });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const at = { x: c.x / px, z: (c.y + 200) / px };
  await page.waitForFunction(() => !!(window as unknown as { __rf3d?: Look }).__rf3d);
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x - 700, 1300, m.z - 2200], [m.x, 500, m.z]), at);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/fireplace-3d.png' });
  // From behind the wall's other face, close: the wall is whole there (50 mm stays).
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x + 300, 900, m.z + 1500], [m.x, 500, m.z]), at);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/fireplace-3d-behind.png' });
});
