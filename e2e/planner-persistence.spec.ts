/**
 * Granskningen 2026-10-20, acceptanstest 8 och 12, against the s2hemagare test
 * account's own project (never Carl's account):
 *
 *  8. What you hide, group or style is still there after a reload. The save
 *     listed 44 of the shape's 68 fields by hand; `hidden` was lost (seen live).
 *  12. Deleting a room with "Ta bort" (the drawing and the room) leaves the objects that
 *     stood in it, and a Cmd+Z after it still saves. The foreign key used to
 *     cascade (the outlet went with the room) and the restored room carried a
 *     dead room id the database refused on every autosave.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
/** "AUDIT 2026-10-20 persistens" on s2hemagare: this test owns the plan and clears it first. */
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

type Shape = {
  id: string;
  type: string;
  roomId?: string;
  name?: string;
  hidden?: boolean;
  groupId?: string;
  fontSize?: number;
  opacity?: number;
  textStyle?: { isBold?: boolean };
  selected?: boolean;
  metadata?: Record<string, unknown>;
};
/**
 * A name of its own per run: the planner links a room to a project room by its name, so a row left by an aborted run
 * named "E2E Kök" took every later run's room on reload and kept the test red (17 dec natt).
 */
const RUN = Date.now().toString(36);
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
/** Rows are stored in millimetres to a ten-thousandth (lib/shapeUnits.ts), so a world value comes back within 1e-5. */
const settle = (_key: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v);
const comparable = (list: Shape[]) =>
  list
    .map(({ selected: _s, ...rest }) => JSON.parse(JSON.stringify(rest), settle) as Shape)
    .sort((a, b) => a.id.localeCompare(b.id));

/** The rooms rows earlier runs of this file made ("E2E Kök <run>", "E2E Bad <run>"): gone before a run draws anew. */
const dropEarlierRows = (page: Page) =>
  page.evaluate(
    async ({ project, base, anon }) => {
      const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))!;
      const token = JSON.parse(localStorage.getItem(key)!).access_token as string;
      for (const prefix of ['E2E Kök ', 'E2E Bad ']) {
        await fetch(`${base}/rest/v1/rooms?project_id=eq.${project}&name=like.${encodeURIComponent(`${prefix}*`)}`, {
          method: 'DELETE',
          headers: { apikey: anon, Authorization: `Bearer ${token}` },
        });
      }
    },
    { project: PROJECT, base: process.env.VITE_SUPABASE_URL ?? '', anon: process.env.VITE_SUPABASE_ANON_KEY ?? '' }
  );

async function openPlanner(page: Page) {
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.waitForTimeout(1500);
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved', { timeout: 15000 });
}

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test.describe.configure({ mode: 'serial' });
test.skip(!EMAIL || !PASSWORD, 'E2E_S2_EMAIL / E2E_S2_PASSWORD not set');

test('8 + 12: a room with a hidden sofa, a group and styled text saves whole; deleting the room keeps its objects', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'sv');
  });
  await login(page, EMAIL, PASSWORD);
  await openPlanner(page);

  // Start from an empty plan: drawings only, the rooms list is left alone here.
  const existing = (await shapes(page)).map((s) => s.id);
  if (existing.length) {
    await page.evaluate((ids) => window.__rfEditorDebug!.execute('shape.delete', { ids, confirmed: true }), existing);
    await waitSaved(page);
  }
  await dropEarlierRows(page);

  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 140, W = 400, H = 300;
  await page.getByTestId('tool-select').click();
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  const nameInput = page.locator('#room-name');
  await expect(nameInput).toBeVisible();
  await nameInput.fill(`E2E Kök ${RUN}`);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await shapes(page)).find((s) => s.type === 'room')?.roomId ?? null, { timeout: 10000 }).not.toBeNull();
  const room = (await shapes(page)).find((s) => s.type === 'room')!;

  // An outlet dropped in the room the way a person drops it (palette drag): it gets the room's id.
  const at = { x: X + 100, y: Y + 240 };
  await page.evaluate(({ at }) => {
    const target = document.elementFromPoint(at.x, at.y)!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'single_outlet');
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y };
    target.dispatchEvent(new DragEvent('dragover', opts));
    target.dispatchEvent(new DragEvent('drop', opts));
  }, { at });
  await expect.poll(async () => (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'single_outlet')?.roomId ?? null).toBe(room.roomId);
  const outlet = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'single_outlet')!;

  // A hidden sofa, two shapes in one group, a bold 24 px half-transparent text.
  const sofa = (await page.evaluate(
    ({ x, y }) => window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_sofa_3', center: { x, y } }),
    { x: X - c.x + 250, y: Y - c.y + 150 }
  )) as Shape;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.update', { id, updates: { hidden: true } }), sofa.id);
  await page.evaluate(({ x, y }) => {
    const add = (shape: Record<string, unknown>) => window.__rfEditorDebug!.execute('shape.add', { shape });
    add({ type: 'rectangle', coordinates: { x, y, width: 40, height: 40 }, groupId: 'e2e-group', isGroupLeader: true });
    add({ type: 'rectangle', coordinates: { x: x + 50, y, width: 40, height: 40 }, groupId: 'e2e-group' });
    add({ type: 'text', text: 'Mät här', coordinates: { x, y: y + 60 }, fontSize: 24, textStyle: { isBold: true }, opacity: 0.5 });
  }, { x: X - c.x + 30, y: Y - c.y + 30 });

  await waitSaved(page);
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
  const before = comparable(await shapes(page));
  expect(before.find((s) => s.id === sofa.id)?.hidden).toBe(true);

  await openPlanner(page);
  // Every field each shape had is back; loading may ADD the room's finishes from the rooms row.
  const after = new Map(comparable(await shapes(page)).map((s) => [s.id, s]));
  expect([...after.keys()].sort()).toEqual(before.map((s) => s.id));
  for (const b of before) expect(after.get(b.id), `${b.type} ${b.id}`).toMatchObject(b);

  // 12: delete the room and its rooms row, then Cmd+Z. The room never points at the row that is gone, every save
  // still lands, and the outlet never left. Since F801 (29 okt, every named room in the drawing is in the rooms
  // list) the room that came back gets a new row on the next load, not none.
  await page.getByTestId('tool-select').click();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  await page.keyboard.press('Delete');
  await page.getByTestId('room-delete-both').click();
  await expect(page.getByText('Rummet och ritningen togs bort')).toBeVisible();
  await waitSaved(page);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).some((s) => s.id === room.id)).toBe(true);
  await waitSaved(page);
  await expect(page.getByText('Kunde inte spara planritningen')).toHaveCount(0);

  await openPlanner(page);
  const left = await shapes(page);
  expect(left.find((s) => s.id === room.id)?.roomId ?? null).not.toBe(room.roomId);
  const kept = left.find((s) => s.id === outlet.id);
  expect(kept, 'the outlet that stood in the room is still on the plan').toBeTruthy();
  expect(kept?.roomId ?? null).not.toBe(room.roomId);
});

/** room_items rows for a shape, read as the signed-in user (RLS applies). */
const postsFor = (page: Page, shapeId: string) =>
  page.evaluate(
    async ({ shapeId, base, anon }) => {
      const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))!;
      const token = JSON.parse(localStorage.getItem(key)!).access_token as string;
      const r = await fetch(`${base}/rest/v1/room_items?select=room_id&floor_map_shape_id=eq.${shapeId}`, {
        headers: { apikey: anon, Authorization: `Bearer ${token}` },
      });
      return (await r.json()) as { room_id: string | null }[];
    },
    { shapeId, base: process.env.VITE_SUPABASE_URL ?? '', anon: process.env.VITE_SUPABASE_ANON_KEY ?? '' }
  );

test('11: an outlet moved to another room is in that room on the plan and in the room list, and Cmd+Z moves it back', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'sv');
  });
  await login(page, EMAIL, PASSWORD);
  await openPlanner(page);
  const existing = (await shapes(page)).map((s) => s.id);
  if (existing.length) {
    await page.evaluate((ids) => window.__rfEditorDebug!.execute('shape.delete', { ids, confirmed: true }), existing);
    await waitSaved(page);
  }
  await dropEarlierRows(page);

  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const drawRoom = async (x: number, name: string) => {
    const Y = c.y + 140, W = 300, H = 260;
    await page.getByTestId('tool-select').click();
    await page.keyboard.press('w');
    for (const [px, py] of [[x, Y], [x + W, Y], [x + W, Y + H], [x, Y + H], [x, Y]]) await tap(page, px, py);
    const input = page.locator('#room-name');
    await expect(input).toBeVisible();
    await input.fill(name);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await shapes(page)).find((s) => s.type === 'room' && s.name === name)?.roomId ?? null, { timeout: 10000 }).not.toBeNull();
    return (await shapes(page)).find((s) => s.type === 'room' && s.name === name)!;
  };
  const kok = await drawRoom(c.x + 120, `E2E Kök ${RUN}`);
  const bad = await drawRoom(c.x + 520, `E2E Bad ${RUN}`);

  const at = { x: c.x + 220, y: c.y + 260 };
  await page.evaluate(({ at }) => {
    const target = document.elementFromPoint(at.x, at.y)!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'single_outlet');
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y };
    target.dispatchEvent(new DragEvent('dragover', opts));
    target.dispatchEvent(new DragEvent('drop', opts));
  }, { at });
  await expect.poll(async () => (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'single_outlet')?.roomId ?? null).toBe(kok.roomId);
  const outlet = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'single_outlet')!;
  // Placing it in a named room puts it in that room's list.
  await expect.poll(async () => (await postsFor(page, outlet.id))[0]?.room_id ?? null, { timeout: 15000 }).toBe(kok.roomId);

  // The object panel shows the post: the status there is the list's status.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), outlet.id);
  await page.getByRole('button', { name: 'Detaljer' }).click();
  await page.getByTestId('row-object-status-toggle').click();
  await expect(page.getByTestId('object-linked-item')).toContainText('Samma post som i rummets lista');
  if (process.env.E2E_SHOT11) await page.getByTestId('object-details-panel').screenshot({ path: process.env.E2E_SHOT11 });

  // Moved 400 px right: into Bad, on the plan at once and in the list once it settles.
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: 400, dy: 0 }), outlet.id);
  expect((await shapes(page)).find((s) => s.id === outlet.id)?.roomId).toBe(bad.roomId);
  await waitSaved(page);
  await expect.poll(async () => (await postsFor(page, outlet.id))[0]?.room_id ?? null, { timeout: 15000 }).toBe(bad.roomId);

  await openPlanner(page);
  expect((await shapes(page)).find((s) => s.id === outlet.id)?.roomId).toBe(bad.roomId);

  // Cmd+Z after a reload has nothing to undo; move it back by hand and the list follows.
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: -400, dy: 0 }), outlet.id);
  await page.keyboard.press('Meta+z');
  expect((await shapes(page)).find((s) => s.id === outlet.id)?.roomId).toBe(bad.roomId);
  await page.keyboard.press('Meta+Shift+z');
  expect((await shapes(page)).find((s) => s.id === outlet.id)?.roomId).toBe(kok.roomId);
  await waitSaved(page);
  await expect.poll(async () => (await postsFor(page, outlet.id))[0]?.room_id ?? null, { timeout: 15000 }).toBe(kok.roomId);
});
