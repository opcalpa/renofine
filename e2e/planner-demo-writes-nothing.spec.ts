/**
 * demo-saves-hit-rls-2026-10-21: the demo lives in the visitor's browser, so
 * nothing they do in it is written to the project's tables. A guest owns no
 * project; every write was refused by RLS (401/403 in the console, and on the
 * floor panel a red "sparades inte" toast for a fault that was not theirs).
 *
 * Five things a visitor does — place an object in the plan, place one in 3D,
 * change an object's status, pick a floor in Golvdetaljer, save a version —
 * and not one POST/PATCH/DELETE reaches /rest/v1/, and the console stays clean.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 180_000 });

type Pt = { x: number; y: number };
type Room = { id: string; roomId?: string; coordinates: { points: Pt[] } };

const call3d = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

/** The largest room the demo links to its rooms table: where a placed outlet mirrors into room_items. */
async function linkedRoom(page: Page) {
  return page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const rooms = (d.getShapes() as unknown as Room[]).filter(
      (s) => (s as unknown as { type: string }).type === 'room' && !!s.roomId && s.coordinates?.points?.length >= 3,
    );
    const area = (p: Pt[]) => Math.abs(p.reduce((a, q, i) => a + q.x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * q.y, 0)) / 2;
    const room = rooms.sort((a, b) => area(b.coordinates.points) - area(a.coordinates.points))[0];
    const pts = room.coordinates.points;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const v = d.getView();
    const px = d.getScale().pixelsPerMm || 0.1;
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return {
      id: room.id,
      // A point off-centre (clear of the room's name), on screen.
      screen: { x: r.left + (c.x - 60) * v.zoom + v.panX, y: r.top + (c.y + 60) * v.zoom + v.panY },
      // A spot clear of the middle (the demo's furniture stands there), for 3D, in mm.
      mm: { x: (Math.min(...xs) + 0.3 * (Math.max(...xs) - Math.min(...xs))) / px, z: (Math.min(...ys) + 0.35 * (Math.max(...ys) - Math.min(...ys))) / px },
    };
  });
}

async function dropObject(page: Page, objectId: string, at: Pt) {
  await page.evaluate(
    ({ objectId, at }) => {
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', objectId);
      for (const type of ['dragover', 'drop']) {
        container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y }));
      }
    },
    { objectId, at },
  );
}

const objectCount = (page: Page) =>
  page.evaluate(
    () => window.__rfEditorDebug!.getShapes().filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject).length,
  );

test('demot: fem vanliga handlingar skickar inget skrivande anrop och ger inga fel i konsolen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const writes: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.method() !== 'HEAD' && /\/rest\/v1\//.test(r.url())) {
      writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
    }
  });
  await openDemoPlanner(page);
  // From the planner on: the overview's own fetches, cut off by the navigation here, are not the planner's.
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  const room = await linkedRoom(page);

  // 1. Place an outlet in the plan, inside a room the demo links to its rooms table.
  const before = await objectCount(page);
  await dropObject(page, 'single_outlet', room.screen);
  await expect.poll(() => objectCount(page)).toBe(before + 1);
  const outlet = await page.evaluate(() => {
    const objs = window.__rfEditorDebug!.getShapes().filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject);
    return objs[objs.length - 1].id;
  });
  await page.keyboard.press('Escape');

  // 2. Its status: planned → installed.
  // Selected, its Detaljer button is the one a visitor sees beside it.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), outlet);
  await page.getByTestId('open-object-details').click();
  const objectPanel = page.getByTestId('object-details-panel');
  await expect(objectPanel).toBeVisible();
  await page.getByTestId('row-object-status-toggle').click();
  await page.getByTestId('object-status-toggle').click();
  await expect
    .poll(() =>
      page.evaluate((id) => {
        const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as { metadata?: { installStatus?: string } } | undefined;
        return s?.metadata?.installStatus;
      }, outlet),
    )
    .toBe('installed');
  await page.keyboard.press('Escape');
  await expect(objectPanel).toBeHidden();

  // 3. Golvdetaljer: the room's floor becomes parquet.
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id], confirmed: true }), outlet);
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), room.id);
  await page.getByTestId('open-room-details').click();
  const floorPanel = page.getByTestId('room-floor-panel');
  await expect(floorPanel).toBeVisible();
  await page.getByTestId('row-floor-material-toggle').click();
  await page.getByTestId('room-floor-material-parkett').click();
  await expect
    .poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { surfaceLabel?: string })?.surfaceLabel, room.id))
    .toBe('parkett');
  await page.keyboard.press('Escape');

  // 4. Spara som version: the demo's versions go to the browser.
  await page.getByTestId('plan-menu-trigger').click();
  await page.getByTestId('plan-menu-versions').click();
  const versions = page.getByTestId('versions-panel');
  await expect(versions).toBeVisible();
  await versions.getByTestId('versions-name').fill('Till snickaren');
  await versions.locator('.bg-primary').click();
  await expect(versions.getByTestId('versions-row')).toHaveCount(1);
  await versions.getByTestId('versions-close').click();

  // 5. Place a cabinet in 3D, on the floor of the same room.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(() => call3d(page, 'counts'), { timeout: 60000 }).not.toBeNull();
  const objectsBefore = ((await call3d<unknown[]>(page, 'objects')) ?? []).length;
  // The camera as the 3D view opens it: the whole flat from above.
  await page.waitForTimeout(1000);
  const canvas = page.locator('canvas[data-engine]');
  const box = (await canvas.boundingBox())!;
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('Underskåp');
  await page.getByTitle('Underskåp', { exact: true }).first().click();
  await expect(page.getByTestId('3d-place-hint')).toBeVisible();
  const onFloor = (await call3d<Pt>(page, 'screenAt', room.mm.x, 0, room.mm.z))!;
  await page.mouse.move(box.x + onFloor.x, box.y + onFloor.y);
  await page.mouse.click(box.x + onFloor.x, box.y + onFloor.y);
  await expect.poll(async () => ((await call3d<unknown[]>(page, 'objects')) ?? []).length).toBe(objectsBefore + 1);

  // Past every debounce (autosave 2.5 s, the rooms-table sync, the object→room mirror).
  await page.waitForTimeout(4000);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
