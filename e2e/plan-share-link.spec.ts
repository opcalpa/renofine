import { test, expect, type Browser, type Page } from '@playwright/test';
import { login } from './helpers/auth';

/**
 * Dela ritningen som en länk (beslut-fable-2026-12-14 § 3) och mottagarens ändringar (beslut-fable-2026-12-15). The owner
 * (the Pro test account) makes the link in the planner. A stranger opens it in an empty browser: on a phone (390 px) she
 * looks, the walls stay and one line says where changes are made; on a computer (1360 px) she moves a piece of furniture,
 * the line "1 ändring · finns bara i den här webbläsaren" offers Spara ändringar, and a reload keeps it. A visitor with an
 * account (the homeowner test account, so no account is made) proposes her change; the owner sees "… har ändrat 1 sak",
 * approves it, takes it back with Ångra and rejects it; the visitor's view loses it. After Stäng länken the page says
 * the link is closed.
 */
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 300_000 });

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';
const HOME_EMAIL = process.env.E2E_HOME_EMAIL ?? '';
const HOME_PASSWORD = process.env.E2E_HOME_PASSWORD ?? '';
const SHOTS = process.env.E2E_SHOTS ?? '';
/** A drawing the Pro test account owns: seven rooms, walls and furniture ("Inventering import 31 okt (bild-treor)"). */
const PROJECT = '29a8b0e1-3996-4d4f-835e-37babacecaa7';

type Pt = { x: number; y: number };
type Shape = {
  id: string;
  type: string;
  name?: string;
  coordinates: { x1?: number; y1?: number; x2?: number; y2?: number; points?: Pt[] };
  metadata?: { isUnifiedObject?: boolean; placementX?: number; placementY?: number };
};
type Debug = { getShapes: () => Shape[]; getSelection: () => string[]; getView: () => { zoom: number; panX: number; panY: number } };

const debug = <T,>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__rfEditorDebug)`) as Promise<T>;
const shapes = (page: Page) => debug<Shape[]>(page, '(d) => d.getShapes().map((s) => ({ id: s.id, type: s.type, name: s.name, coordinates: s.coordinates, metadata: s.metadata }))');
const selection = (page: Page) => debug<string[]>(page, '(d) => d.getSelection()');

async function toScreen(page: Page, p: Pt): Promise<Pt> {
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const v = await debug<{ zoom: number; panX: number; panY: number }>(page, '(d) => d.getView()');
  return { x: box.x + p.x * v.zoom + v.panX, y: box.y + p.y * v.zoom + v.panY };
}

/** The view switch: four buttons, or one button whose menu holds them. */
async function openView(page: Page, id: 'view-plan' | 'view-wall' | 'view-3d' | 'view-walk') {
  const menu = page.getByTestId('view-switch');
  const item = page.getByTestId(id);
  // The wall view re-renders its top bar while it loads; an open menu can close under the click. Try again then.
  for (let attempt = 0; attempt < 4; attempt++) {
    if ((await menu.count()) > 0 && !(await item.isVisible())) await menu.click();
    try {
      await item.click({ timeout: 5_000 });
      return;
    } catch {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
  }
  await item.click();
}

/** The chosen view: the label on the view menu's button. */
const LABEL: Record<string, RegExp> = { 'view-plan': /Plan/, 'view-wall': /Vägg|Wall/, 'view-3d': /3D/, 'view-walk': /Gå|Walk/ };
async function pressed(page: Page, id: string) {
  await expect(page.getByTestId('view-switch')).toHaveText(LABEL[id], { timeout: 30_000 });
}

let link = '';

async function ownerDialog(page: Page) {
  await login(page, PRO_EMAIL, PRO_PASSWORD);
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('planner-share-menu').click();
  await page.getByTestId('planner-share-link').click();
  const dialog = page.getByTestId('share-plan-dialog');
  await expect(dialog.getByTestId('share-plan-url')).toHaveValue(/\/r\/[a-z0-9]{16}/, { timeout: 15_000 });
  return dialog;
}

async function guestWalksThrough(browser: Browser, viewport: { width: number; height: number }) {
  const phone = viewport.width < 500;
  const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, locale: 'sv-SE' });
  const page = await context.newPage();
  await page.goto(link);

  // On a phone: one line at the top says where changes are made, no row over the drawing.
  // On a computer: the row says she may change anything and the owner's drawing changes only on a yes.
  if (phone) {
    await expect(page.getByTestId('guest-phone-hint')).toHaveText('Ändra på datorn', { timeout: 30_000 });
    await expect(page.getByTestId('shared-plan-bar')).toHaveCount(0);
  } else {
    const bar = page.getByTestId('shared-plan-bar');
    await expect(bar).toContainText(/Ändra fritt\. .*ändras bara om/, { timeout: 30_000 });
    await expect(bar.getByTestId('shared-plan-draw-own')).toHaveText('Rita din egen bostad');
    await expect(bar.locator('.bg-primary')).toHaveCount(0);
  }
  await expect(page.getByTestId('planner-main-menu')).toHaveCount(0);
  await expect(page.getByTestId('planner-share-link')).toHaveCount(0);

  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as { __rfEditorDebug?: Debug }).__rfEditorDebug?.getShapes().some((s) => s.type === 'room'), undefined, { timeout: 30_000 });
  const all = await shapes(page);

  // A room: a click marks it.
  const room = all.filter((s) => s.type === 'room' && (s.coordinates.points?.length ?? 0) > 2)[0];
  const pts = room.coordinates.points!;
  const roomMid = await toScreen(page, { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length });
  await page.mouse.click(roomMid.x, roomMid.y);
  await expect.poll(() => selection(page), { timeout: 10_000 }).toContain(room.id);
  // Its details open, to read; closed again so the next click lands on the drawing (on a phone they cover half of it).
  // Read mode (a phone) opens the details at the click; drawing (a computer) opens them as for the owner.
  if (phone) await page.getByTestId('room-floor-close').click({ timeout: 10_000 });
  else await page.keyboard.press('Escape');

  // A piece of furniture: a click marks it too.
  const thing = all.find((s) => s.metadata?.isUnifiedObject && s.metadata.placementX !== undefined)!;
  const thingAt = await toScreen(page, { x: thing.metadata!.placementX!, y: thing.metadata!.placementY! });
  await page.mouse.click(thingAt.x, thingAt.y);
  await expect.poll(() => selection(page), { timeout: 10_000 }).toContain(thing.id);
  // Read mode (a phone) opens the details at the click; drawing (a computer) opens them as for the owner.
  if (phone) await page.getByTestId('object-details-close').click({ timeout: 10_000 });
  else await page.keyboard.press('Escape');

  // On a phone a wall dragged 150 px stays where it was.
  if (phone) {
    const wall = all.find((s) => s.type === 'wall')!;
    const before = JSON.stringify(wall.coordinates);
    const wallAt = await toScreen(page, { x: (wall.coordinates.x1! + wall.coordinates.x2!) / 2, y: (wall.coordinates.y1! + wall.coordinates.y2!) / 2 });
    await page.mouse.move(wallAt.x, wallAt.y);
    await page.mouse.down();
    await page.mouse.move(wallAt.x + 150, wallAt.y + 150, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = (await shapes(page)).find((s) => s.id === wall.id)!;
    expect(JSON.stringify(after.coordinates)).toBe(before);
  }

  // All four views.
  await page.keyboard.press('Escape');
  await debug(page, `(d) => d.select(['${room.id}'])`);
  await openView(page, 'view-wall');
  await expect(page.locator('[data-elevation-objects]')).toBeVisible({ timeout: 30_000 });
  await openView(page, 'view-3d');
  await pressed(page, 'view-3d');
  await openView(page, 'view-walk');
  await pressed(page, 'view-walk');
  await openView(page, 'view-plan');
  await pressed(page, 'view-plan');

  // Opened at ?view=3d it starts in 3D.
  await page.goto(`${link}?view=3d`);
  await pressed(page, 'view-3d');
  return { context, page };
}

test.beforeAll(() => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
});

test('the owner makes a link; Kopiera länken is the one primary button, and Börja i writes the view into the address', async ({ page }) => {
  const dialog = await ownerDialog(page);
  await expect(dialog.locator('.bg-primary')).toHaveCount(1);
  await expect(dialog.getByTestId('share-plan-copy')).toHaveClass(/bg-primary/);
  await dialog.getByTestId('share-view-3d').click();
  await expect(dialog.getByTestId('share-plan-url')).toHaveValue(/[?&]view=3d(&|$)/);
  await dialog.getByTestId('share-view-plan').click();
  await expect(dialog.getByTestId('share-plan-url')).not.toHaveValue(/view=/);
  link = new URL(await dialog.getByTestId('share-plan-url').inputValue()).pathname;
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1360, height: 860 }]) {
  test(`a stranger opens it at ${viewport.width} px: four views, a room and a chair to click, and the walls stay`, async ({ browser }) => {
    expect(link).toMatch(/^\/r\//);
    const { context } = await guestWalksThrough(browser, viewport);
    await context.close();
  });
}

/** The furniture the visitor moves: the first piece with a place on the plan. */
let movedThing = '';
let ownersPlace: Pt | null = null;

const placeOf = async (page: Page, id: string): Promise<Pt> => {
  const thing = (await shapes(page)).find((s) => s.id === id)!;
  return { x: thing.metadata!.placementX!, y: thing.metadata!.placementY! };
};

/** Drags a piece of furniture 120 px to the right and says where it was. */
async function dragThing(page: Page, id?: string): Promise<{ id: string; from: Pt }> {
  await page.waitForFunction(() => (window as unknown as { __rfEditorDebug?: Debug }).__rfEditorDebug?.getShapes().some((s) => s.type === 'room'), undefined, { timeout: 30_000 });
  // The drawing is framed once it has loaded: wait until the view stands still before aiming at it.
  let view = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await debug(page, '(d) => d.getView()'));
    const still = now === view;
    view = now;
    return still;
  }, { timeout: 15_000, intervals: [700] }).toBe(true);
  const all = await shapes(page);
  const thing = id ? all.find((s) => s.id === id)! : all.find((s) => s.metadata?.isUnifiedObject && s.metadata.placementX !== undefined)!;
  const from = { x: thing.metadata!.placementX!, y: thing.metadata!.placementY! };
  const at = await toScreen(page, from);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 120, at.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await placeOf(page, thing.id)).x, { timeout: 10_000 }).not.toBeCloseTo(from.x, 0);
  return { id: thing.id, from };
}

test('a stranger on a computer moves a chair: one line offers Spara ändringar, a reload keeps it, and the owner drawing is untouched', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, locale: 'sv-SE' });
  const page = await context.newPage();
  await page.goto(link);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('guest-changes-bar')).toHaveCount(0);
  const moved = await dragThing(page);
  movedThing = moved.id;
  ownersPlace = moved.from;
  const bar = page.getByTestId('guest-changes-bar');
  await expect(bar).toContainText('1 ändring · finns bara i den här webbläsaren', { timeout: 10_000 });
  await expect(bar.getByTestId('guest-save-changes')).toHaveClass(/bg-primary/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guest-bar.png` });

  // Kept in this browser: the reload brings it back, the owner's place is not where it stands.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId('guest-changes-bar')).toContainText('1 ändring', { timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as { __rfEditorDebug?: Debug }).__rfEditorDebug?.getShapes().some((s) => s.type === 'room'), undefined, { timeout: 30_000 });
  expect((await placeOf(page, movedThing)).x).not.toBeCloseTo(ownersPlace.x, 0);

  // Spara ändringar asks for an address and offers two things; proposing is the one primary button.
  await page.getByTestId('guest-save-changes').click();
  const dialog = page.getByTestId('guest-save-dialog');
  await expect(dialog.getByTestId('guest-save-email')).toBeVisible();
  await expect(dialog.locator('.bg-primary')).toHaveCount(1);
  await expect(dialog.getByTestId('guest-save-propose')).toHaveClass(/bg-primary/);
  await expect(dialog.getByTestId('guest-save-copy')).toHaveText('Spara egen kopia');
  if (SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/guest-dialog.png` });
  }
  await context.close();
});

test('a visitor with an account proposes her change; the owner approves it, takes it back and rejects it', async ({ browser, page }) => {
  test.skip(!HOME_EMAIL || !HOME_PASSWORD, 'E2E_HOME_EMAIL / E2E_HOME_PASSWORD not set');
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, locale: 'sv-SE' });
  const visitor = await context.newPage();
  await login(visitor, HOME_EMAIL, HOME_PASSWORD);
  await visitor.goto(link);
  await expect(visitor.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30_000 });
  const moved = await dragThing(visitor, movedThing || undefined);
  movedThing = moved.id;
  ownersPlace = moved.from;
  await visitor.getByTestId('guest-save-changes').click();
  const dialog = visitor.getByTestId('guest-save-dialog');
  await expect(dialog.getByTestId('guest-save-email')).toHaveCount(0);
  await dialog.getByTestId('guest-save-name').fill('Provgästen');
  await dialog.getByTestId('guest-save-propose').click();
  await expect(visitor.getByTestId('guest-changes-sent')).toContainText(/Sparat\. .* ser 1 ändring/, { timeout: 15_000 });

  // The owner (the Pro test account reads English): the pill names her, the dock shows one change, Godkänn moves the chair, Ångra takes it back.
  await login(page, PRO_EMAIL, PRO_PASSWORD);
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  const pill = page.getByTestId('proposals-pill');
  await expect(pill).toHaveText(/Provgästen (har ändrat 1 sak|changed 1 thing)/, { timeout: 30_000 });
  await pill.click();
  const dock = page.getByTestId('proposal-dock');
  await expect(dock.getByTestId('proposal-title')).toHaveText(/^(Flyttat|Moved) /);
  await expect(dock.locator('.bg-primary')).toHaveCount(1);
  if (SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/owner-dock.png` });
  }
  expect((await placeOf(page, movedThing)).x).toBeCloseTo(ownersPlace!.x, 0);
  await dock.getByTestId('proposal-approve').click();
  await expect.poll(async () => (await placeOf(page, movedThing)).x, { timeout: 10_000 }).not.toBeCloseTo(ownersPlace!.x, 0);
  await expect(pill).toHaveCount(0);
  await page.getByRole('button', { name: /^(Ångra|Undo)$/ }).first().click();
  await expect.poll(async () => (await placeOf(page, movedThing)).x, { timeout: 10_000 }).toBeCloseTo(ownersPlace!.x, 0);
  await expect(pill).toBeVisible();

  // Avvisa: gone from the owner's list, after a reload too, and the drawing stays as the owner had it.
  await pill.click();
  await page.getByTestId('proposal-dock').getByTestId('proposal-reject').click();
  await expect(pill).toHaveCount(0);
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('proposals-pill')).toHaveCount(0);
  expect((await placeOf(page, movedThing)).x).toBeCloseTo(ownersPlace!.x, 0);

  // The visitor opens the link again: the rejected change has left her view.
  await visitor.goto(link);
  await expect(visitor.getByText(/sa nej till en av dina ändringar/)).toBeVisible({ timeout: 30_000 });
  await visitor.waitForFunction(() => (window as unknown as { __rfEditorDebug?: Debug }).__rfEditorDebug?.getShapes().some((s) => s.type === 'room'), undefined, { timeout: 30_000 });
  expect((await placeOf(visitor, movedThing)).x).toBeCloseTo(ownersPlace!.x, 0);
  await context.close();
});

test('after Stäng länken the visitor is told the link is closed', async ({ page, browser }) => {
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'sv-SE' });
  const visitor = await guest.newPage();
  await visitor.goto(link);
  await expect(visitor.getByTestId('guest-phone-hint')).toBeVisible({ timeout: 30_000 });

  const dialog = await ownerDialog(page);
  await dialog.getByTestId('share-plan-close-link').click();
  await expect(dialog.getByTestId('share-plan-closed')).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByTestId('shared-plan-closed')).toContainText('Länken är stängd. Be den som skickade den om en ny.', { timeout: 30_000 });
  await guest.close();
});
