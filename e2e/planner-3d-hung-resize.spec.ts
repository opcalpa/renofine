/**
 * A thing hung high on a wall, its ends in the side walls, resizes from its side grip in 3D, seen from inside the room (Carl
 * 11 dec: the bathroom mirror would not). The grip moves its own end, and the width follows the hand without a jump.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type S = { id: string; metadata?: Record<string, unknown>; wallRelative?: { width: number; wallId: string } };

test('3D: spegeln högt på väggen blir smalare när vänstra greppet dras inåt, utan hopp', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 150, y: c.y - 250 }, { x: c.x + 150, y: c.y - 250 }, { x: c.x + 150, y: c.y + 250 }, { x: c.x - 150, y: c.y + 250 }, { x: c.x - 150, y: c.y - 250 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  // On the north wall's inside, in its middle.
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'plumbing_mirror');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y - 235) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await page.keyboard.press('Escape');
  const mirror = await page.evaluate(() => {
    const m = (window.__rfEditorDebug!.getShapes() as unknown as S[]).find((s) => s.metadata?.unifiedObjectId === 'plumbing_mirror')!;
    // Wide and high, as a bathroom mirror over a double vanity hangs.
    // As the row would write it: the stored size and the place on the wall agree. 3 000 on a 3 000 centre line: 60 into each side wall.
    const rel = m.wallRelative as unknown as Record<string, number>;
    window.__rfEditorDebug!.execute('shape.update', {
      id: m.id,
      updates: {
        metadata: { ...m.metadata, customWidthMM: 3000, elevationBottom: 1300, elevationHeight: 900 },
        wallRelative: { ...rel, distanceFromWallStart: 0, width: 3000, elevationBottom: 1300, height: 900 },
      },
    });
    window.__rfEditorDebug!.select([m.id]);
    return { id: m.id, onWall: !!m.wallRelative?.wallId };
  });
  expect(mirror.onWall).toBe(true);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __rf3dScene?: { lookFrom?: unknown } }).__rf3dScene?.lookFrom), { timeout: 30000 }).toBe('function');
  // Stand in the room at the mirror's middle height, a little back, as Carl did: a level plane there lies along the view.
  await page.evaluate((id) => {
    const s = (window as unknown as { __rf3dScene: { gripsOf: (id: string) => { edge: string; at: [number, number, number] }[]; target: () => number[]; lookFrom: (f: number[], a: number[]) => void } }).__rf3dScene;
    const g = s.gripsOf(id);
    const l = g.find((x) => x.edge === 'left')!.at;
    const r = g.find((x) => x.edge === 'right')!.at;
    const mid = [(l[0] + r[0]) / 2, l[1], (l[2] + r[2]) / 2];
    const room = s.target();
    const dx = room[0] - mid[0], dz = room[2] - mid[2];
    const k = 3800 / Math.max(1, Math.hypot(dx, dz));
    // Below the mirror's middle, looking a little down past it, as Carl's view: the ceiling lights and the vanity's top both in sight.
    s.lookFrom([mid[0] + dx * k, mid[1] - 450, mid[2] + dz * k], [mid[0], mid[1] - 700, mid[2]]);
  }, mirror.id);
  await page.waitForTimeout(500);
  const left = page.getByTestId('3d-grip-left');
  const right = page.getByTestId('3d-grip-right');
  await expect(left).toBeVisible({ timeout: 30000 });
  const a = (await left.boundingBox())!;
  const b = (await right.boundingBox())!;
  const from = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  // A quarter of the way toward the other grip: the mirror should lose about a quarter of its width.
  const to = { x: from.x + (b.x - a.x) / 4, y: from.y + (b.y - a.y) / 4 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  await page.mouse.up();
  const after = await page.evaluate((id) => {
    const s = (window as unknown as { __rf3dScene: { shape: (id: string) => { wallRelative?: { distanceFromWallStart: number; width: number } } | null } }).__rf3dScene.shape(id);
    return s?.wallRelative ?? null;
  }, mirror.id);
  // Wider than the wall (2 880 inside, mirror 3 000): its ends in the side walls, as Carl's 1 950 mirror in a narrower
  // niche. Pulled in a quarter from the left: about 2 250 wide, and the left end moved, not the right.
  expect(after).not.toBeNull();
  expect(after!.width).toBeGreaterThan(1900);
  expect(after!.width).toBeLessThan(2600);
  expect(Math.round(after!.distanceFromWallStart + after!.width)).toBe(3000);
});
