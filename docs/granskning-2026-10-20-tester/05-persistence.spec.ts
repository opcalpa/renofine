import { test, expect, Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

const PROJECT = 'e332d224-4498-4c5e-9619-cf593063ce99';
const EMAIL = 'carl.palmquist+s2hemagare@gmail.com';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
type Shape = { id: string; type: string; area?: number; thicknessMM?: number; hidden?: boolean; roomId?: string; name?: string; parentWallId?: string; positionOnWall?: number; coordinates?: unknown; metadata?: Record<string, unknown>; planId?: string };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);
const snap = (s: Shape[]) => s.map((x) => ({ id: x.id, type: x.type, area: x.area, t: x.thicknessMM, hidden: x.hidden, roomId: x.roomId, name: x.name, parent: x.parentWallId, pos: x.positionOnWall, coords: x.coordinates, px: x.metadata?.placementX, py: x.metadata?.placementY, w: x.metadata?.widthMM, planId: x.planId })).sort((a, b) => a.id.localeCompare(b.id));
async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120);
}
async function openPlanner(page: Page) {
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.waitForTimeout(1500);
}

test('claim 2: owner save → reload keeps geometry, relationships and flags', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('renofine.editorV2', '1'); localStorage.setItem('i18nextLng', 'sv'); });
  await page.goto('/auth');
  await page.locator('#signin-email').fill(EMAIL);
  await page.locator('#signin-password').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/(start|projects)/, { timeout: 20000 });
  await openPlanner(page);
  log('initial-shapes', (await shapes(page)).length);
  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 140, W = 400, H = 300;
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  await page.waitForTimeout(700);
  // Name the room through the naming card (creates the rooms-table link if the product does that).
  const nameInput = page.locator('#room-name');
  if (await nameInput.isVisible()) { await nameInput.fill('Kök'); await page.keyboard.press('Enter'); await page.waitForTimeout(800); }
  let s = await shapes(page);
  const room = s.find((x) => x.type === 'room')!;
  const top = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { y1: number; y2: number }; return Math.abs(cc.y1 - cc.y2) < 1 && cc.y1 < (Y - c.y) + 10; })!;
  log('room-after-naming', { id: room.id, name: room.name, roomId: room.roomId, area: room.area });
  await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.3, kind: 'door', widthMM: 900 }), top.id);
  await page.evaluate(({ id }) => window.__rfEditorDebug!.execute('wall.setThickness', { ids: [id], thicknessMM: 200 }), { id: top.id });
  const outlet = (await page.evaluate(({ cx, cy, roomId }) => window.__rfEditorDebug!.execute('object.place', { definitionId: 'double_outlet', center: { x: cx, y: cy }, roomId }), { cx: X - c.x + 200, cy: Y - c.y + 150, roomId: room.roomId ?? null })) as Shape | null;
  const sofa = (await page.evaluate(({ cx, cy }) => window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_sofa_3', center: { x: cx, y: cy } }), { cx: X - c.x + 250, cy: Y - c.y + 220 })) as Shape | null;
  log('placed', { outlet: outlet && { id: outlet.id, roomId: outlet.roomId, px: outlet.metadata?.placementX }, sofa: sofa && { id: sofa.id } });
  // Hide the sofa (Cmd+Shift+H) — the architecture agent says `hidden` is not persisted.
  if (sofa) {
    await page.evaluate((id) => (window.__rfEditorDebug as unknown as { select: (ids: string[]) => void }).select([id]), sofa.id);
    await page.keyboard.press('Meta+Shift+h');
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(4500); // autosave debounce 2.5 s + network
  const before = snap(await shapes(page));
  log('before-reload', before);
  await page.screenshot({ path: 'results/05-before-reload.png' });

  await openPlanner(page);
  const after = snap(await shapes(page));
  log('after-reload', after);
  await page.screenshot({ path: 'results/05-after-reload.png' });
  const byId = new Map(after.map((x) => [x.id, x]));
  const diffs: string[] = [];
  for (const b of before) {
    const a = byId.get(b.id);
    if (!a) { diffs.push(`MISSING ${b.type} ${b.id}`); continue; }
    for (const k of Object.keys(b) as (keyof typeof b)[]) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diffs.push(`${b.type} ${b.id.slice(0, 8)} ${String(k)}: ${JSON.stringify(b[k])} → ${JSON.stringify(a[k])}`);
    }
  }
  for (const a of after) if (!before.find((b) => b.id === a.id)) diffs.push(`EXTRA ${a.type} ${a.id}`);
  log('diffs', diffs);

  // D5: move the outlet far outside the room; does roomId follow?
  if (outlet) {
    await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: 800, dy: 0 }), outlet.id);
    await page.waitForTimeout(300);
    const moved = (await shapes(page)).find((x) => x.id === outlet.id);
    log('outlet-after-move-out', { roomId: moved?.roomId, px: moved?.metadata?.placementX });
    await page.keyboard.press('Meta+z');
  }
  await page.waitForTimeout(4000);
});
