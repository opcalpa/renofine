/**
 * 3D-passet (våg 3a, agent A):
 * - ett rundat hörn i planen står runt i 3D: båda väggarnas halva av böjen ritas som
 *   en böjd kropp ur väggrafens kontur, de raka bitarna slutar där böjen börjar;
 * - Vägg → 3D: kameran står i rummet framför väggen man tittade på i väggvyn.
 * Mätt genom scenen (dev-handtaget), inte pixlarna; RF_SHOTS sparar skärmbilder.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

const SHOTS = process.env.RF_SHOTS;

type SceneHandle = Record<string, (...a: unknown[]) => unknown>;
const scene = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: SceneHandle }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;
const look = (page: Page, from: [number, number, number], at: [number, number, number]) =>
  page.evaluate(([f, a]) => (window as unknown as { __rf3d?: { look: (f: number[], a: number[]) => void } }).__rf3d?.look(f, a), [from, at] as const);

test('ett rundat hörn i planen står runt i 3D', async ({ page }) => {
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
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // The top-right corner gets 600 mm on the inside, on both walls' ends that meet there.
  const corner = await page.evaluate((c) => {
    const dbg = window.__rfEditorDebug!;
    const walls = dbg.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; metadata?: Record<string, unknown>; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    const at = { x: c.x + 250, y: c.y - 200 };
    const near = (x: number, y: number) => Math.hypot(x - at.x, y - at.y) < 1;
    const ends = walls.flatMap((w) => [
      ...(near(w.coordinates.x1, w.coordinates.y1) ? [{ w, end: 'start' }] : []),
      ...(near(w.coordinates.x2, w.coordinates.y2) ? [{ w, end: 'end' }] : []),
    ]);
    for (const { w, end } of ends) {
      const radii = { ...((w.metadata?.cornerRadiiMM as object) ?? {}), [end]: 600 };
      dbg.execute('shape.update', { id: w.id, updates: { metadata: { ...(w.metadata ?? {}), cornerRadiiMM: radii } } });
    }
    const px = (dbg as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm || 0.1;
    return { walls: ends.map((e) => e.w.id), x: at.x / px, z: at.y / px };
  }, c);
  expect(corner.walls).toHaveLength(2);
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).toMatchObject({ walls: 4, rooms: 1 });
  const bends = (await scene<{ wallId: string; end: string; points: number }[]>(page, 'bends'))!;
  expect(bends.map((b) => b.wallId).sort()).toEqual([...corner.walls].sort());
  // A quarter turn split in two halves, 16 segments per quarter: 8 + 1 points per half at least.
  expect(bends.every((b) => b.points >= 9)).toBe(true);

  if (SHOTS) {
    // From inside the room, looking up into the bend.
    await look(page, [corner.x - 3600, 1500, corner.z + 3000], [corner.x - 300, 1200, corner.z + 300]);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/A-1-rundad-vagg-3d-efter.png` });
    await look(page, [corner.x + 2500, 4200, corner.z - 2500], [corner.x - 400, 600, corner.z + 400]);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/A-1-rundad-vagg-3d-utsida-efter.png` });
  }
});

test('Vägg → 3D: kameran står i rummet framför väggen man tittade på', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openDemoPlanner(page);
  // The plan's own debug handle is gone in 3D: read the walls and the kitchen first, in mm.
  const plan = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug as unknown as { getShapes: () => { id: string; type: string; name?: string; coordinates: { x1: number; y1: number; x2: number; y2: number; points?: { x: number; y: number }[] } }[]; getScale: () => { pixelsPerMm: number } };
    const px = dbg.getScale().pixelsPerMm || 0.1;
    const shapes = dbg.getShapes();
    const room = shapes.find((s) => s.type === 'room' && /kök/i.test(s.name ?? ''))!;
    return {
      kitchen: room.id,
      room: room.coordinates.points!.map((p) => ({ x: p.x / px, y: p.y / px })),
      walls: Object.fromEntries(
        shapes.filter((s) => s.type === 'wall').map((w) => [w.id, { x: (w.coordinates.x1 + w.coordinates.x2) / 2 / px, z: (w.coordinates.y1 + w.coordinates.y2) / 2 / px }]),
      ),
    };
  });
  await page.evaluate((i) => (window.__rfEditorDebug as unknown as { select: (ids: string[]) => void }).select(i), [plan.kitchen]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  const wallView = page.locator('[data-elevation-objects]');
  await expect(wallView).toBeVisible({ timeout: 15000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-2-vaggvy-fore-3d.png` });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(wallView).toHaveCount(0);

  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).not.toBeNull();
  const focus = (await scene<string>(page, 'focusWall'))!;
  expect(focus).toBeTruthy();
  const mid = plan.walls[focus];
  expect(mid).toBeTruthy();
  // Not painted selection blue: you came to see the wall itself.
  expect(await scene<string[]>(page, 'selectedIds')).toEqual([]);

  // The camera stands inside the kitchen, at eye height, and looks at the middle of that wall.
  const inside = (x: number, y: number) => {
    let hit = false;
    for (let i = 0, j = plan.room.length - 1; i < plan.room.length; j = i++) {
      const a = plan.room[i], b = plan.room[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  await expect.poll(async () => {
    const cam = await scene<number[]>(page, 'camera');
    const target = await scene<number[]>(page, 'target');
    if (!cam || !target) return null;
    return {
      // Straight out from the wall through the room: the kitchen is 2 m deep, so far enough back to see the
      // whole wall is behind its far wall, which is then drawn cut down.
      facing: Math.abs(cam[0] - target[0]) < 1 || Math.abs(cam[2] - target[2]) < 1,
      throughRoom: inside((cam[0] + target[0]) / 2, (cam[2] + target[2]) / 2),
      eye: cam[1] > 1200 && cam[1] < 2000,
      // On the wall's line, in front of the kitchen (a long outer wall runs on past the room).
      atWall: Math.abs(target[2] - mid.z) < 200 || Math.abs(target[0] - mid.x) < 200,
      inFront: inside(target[0], target[2] + 1) || inside(target[0], target[2] - 1) || inside(target[0] + 1, target[2]) || inside(target[0] - 1, target[2]),
    };
  }, { timeout: 20000 }).toEqual({ facing: true, throughRoom: true, eye: true, atWall: true, inFront: true });
  // Nothing stands between the camera and the wall: the far wall is cut down.
  const cam = (await scene<number[]>(page, 'camera'))!;
  if (!inside(cam[0], cam[2])) expect((await scene<string[]>(page, 'cut'))!.length).toBeGreaterThan(0);
  if (process.env.RF_DEBUG) console.log(JSON.stringify({ cam: await scene(page, 'camera'), target: await scene(page, 'target'), room: plan.room, mid }));
  if (SHOTS) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/A-2-vagg-till-3d-efter.png` });
    if (process.env.RF_DEBUG) {
      await look(page, [2000, 5000, 6000], [2000, 500, 500]);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/A-debug-kok.png` });
    }
  }
});
