/**
 * Granskningen 2026-10-20, acceptanstest 8 och 12, against the s2hemagare test
 * account's own project (never Carl's account):
 *
 *  8. What you hide, group or style is still there after a reload. The save
 *     listed 44 of the shape's 68 fields by hand; `hidden` was lost (seen live).
 *  12. Deleting a room with "Ta bort ritningen + rummet" leaves the objects that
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
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const comparable = (list: Shape[]) =>
  list
    .map(({ selected: _s, ...rest }) => JSON.parse(JSON.stringify(rest)) as Shape)
    .sort((a, b) => a.id.localeCompare(b.id));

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
    localStorage.setItem('renofine.editorV2', '1');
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

  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 140, W = 400, H = 300;
  await page.getByTestId('tool-select').click();
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  const nameInput = page.locator('#room-name');
  await expect(nameInput).toBeVisible();
  await nameInput.fill('E2E Kök');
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

  // 12: delete the room and its rooms row, then Cmd+Z. The room comes back without a link
  // (its rooms row is gone for good), every save still lands, and the outlet never left.
  await page.getByTestId('tool-select').click();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  await page.keyboard.press('Delete');
  await page.getByRole('button', { name: /Ta bort ritningen \+ rummet/ }).click();
  await expect(page.getByText('Rummet och ritningen togs bort')).toBeVisible();
  await waitSaved(page);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).some((s) => s.id === room.id)).toBe(true);
  await waitSaved(page);
  await expect(page.getByText('Kunde inte spara planritningen')).toHaveCount(0);

  await openPlanner(page);
  const left = await shapes(page);
  expect(left.find((s) => s.id === room.id)?.roomId ?? null).toBeNull();
  const kept = left.find((s) => s.id === outlet.id);
  expect(kept, 'the outlet that stood in the room is still on the plan').toBeTruthy();
  expect(kept?.roomId ?? null).toBeNull();
});
