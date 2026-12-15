/**
 * A wall along several rooms is one wall, and the click says which face (dom 9 dec, Carl's corridor wall): in the
 * demo the wall between the hall and the kitchen and bath runs on past the hall. Clicked from the hall, the row says
 * "mot Hall · 5 000 mm", its colour paints the hall's part only, and a double-click opens Väggdetaljer on that part.
 * Real mouse in 3D throughout.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Scene = { counts: () => { walls: number }; screenAt: (x: number, y: number, z: number) => { x: number; y: number } };

// The demo's wall at y = 2 100 mm runs x −100 … 6 300; the hall is on its y > 2 100 side from x 0 to 5 000.
const ON_HALL_FACE: [number, number, number] = [1800, 1400, 2205];

async function clickHallFace(page: Page, dbl = false) {
  const box = (await page.locator('canvas').last().boundingBox())!;
  const at = await page.evaluate((p) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(p[0], p[1], p[2]), ON_HALL_FACE);
  if (dbl) await page.mouse.dblclick(box.x + at.x, box.y + at.y);
  else await page.mouse.click(box.x + at.x, box.y + at.y);
}

test('väggen mot hallen: raden säger delen, kulören målar bara hallens del, dubbelklick öppnar Väggdetaljer där', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().walls ?? 0), { timeout: 20000 })
    .toBeGreaterThan(5);
  await page.evaluate(() => (window as unknown as { __rf3d: Look }).__rf3d.look([1800, 1600, 3200], [1800, 1400, 2100]));
  await page.waitForTimeout(900);

  await clickHallFace(page);
  const row = page.getByTestId('3d-wall-row');
  await expect(row.getByTestId('3d-wall-face-room')).toHaveText(/mot Hall · 5\s000 mm/);

  // Dubbelklick betyder Detaljer: Väggdetaljer on the hall's part, the only part marked "den du ser".
  await clickHallFace(page, true);
  await expect(page.getByTestId('wall-side-viewed')).toHaveCount(1);
  await expect(page.getByTestId('wall-side-viewed').locator('xpath=ancestor::*[contains(., "Mot Hall")][1]')).toBeVisible();
  await page.keyboard.press('Escape');

  // The row's colour writes the hall's part of the face, nothing else.
  await clickHallFace(page);
  await row.getByTestId('3d-wall-face-colour').click();
  await expect(page.getByTestId('3d-wall-menu')).toContainText(/mot hall/i);
  await page.getByTestId('wall-side-swatch').nth(3).click();
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);
  const painted = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes();
    const name = (id: string) => shapes.find((s) => s.id === id)?.name;
    return shapes
      .filter((s) => s.type === 'wall' && s.sides)
      .flatMap((w) => (['front', 'back'] as const).flatMap((side) => {
        const f = w.sides?.[side];
        if (!f) return [];
        return [...(f.color ? [`${side}:hela`] : []), ...Object.keys(f.byRoom ?? {}).map((id) => `${side}:${name(id)}`)];
      }));
  });
  expect(painted).toEqual([expect.stringMatching(/:Hall$/)]);
  expect(errors).toEqual([]);
});
