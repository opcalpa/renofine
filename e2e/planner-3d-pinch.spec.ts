/**
 * Two fingers zoom in 3D (Carl 18 dec: "testade 3d via mobilen och kunde inte pinch zooma mig runt i ritningen,
 * bara vrida runt perspektivet"). Fingers apart: the camera comes closer; together: it backs away.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE', hasTouch: true });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1200, height: 800 } });
test.describe.configure({ timeout: 180_000 });

type V3 = [number, number, number];
const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3d?: { camera: () => { from: V3; at: V3 | null } } }).__rf3d?.camera() ?? null);
const distance = async (page: Page) => {
  const c = (await camera(page))!;
  return Math.hypot(c.from[0] - c.at![0], c.from[1] - c.at![1], c.from[2] - c.at![2]);
};

async function pinch(page: Page, cx: number, cy: number, fromGap: number, toGap: number) {
  const cdp = await page.context().newCDPSession(page);
  const points = (g: number) => [{ x: cx - g / 2, y: cy, id: 1 }, { x: cx + g / 2, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(fromGap) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(fromGap + ((toGap - fromGap) * i) / 10) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
}

test('nyp med två fingrar zoomar 3D in och ut', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => camera(page).then((c) => c?.at ?? null), { timeout: 30000 }).not.toBeNull();
  await page.waitForTimeout(800);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;

  const start = await distance(page);
  await pinch(page, cx, cy, 100, 300);
  const closer = await distance(page);
  expect(closer).toBeLessThan(start * 0.7);

  await pinch(page, cx, cy, 300, 100);
  expect(await distance(page)).toBeGreaterThan(closer * 1.5);
});
