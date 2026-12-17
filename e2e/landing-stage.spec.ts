/**
 * The landing hero is the product (BACKLOG landing-stage-real-planner-2026-11-03): the demo project in
 * the app's own views, in a frame, the plan open to change in that page only. These guard what the visitor does: the one green button
 * opens a sheet to draw on (a computer) or the new-project card (a phone, which never draws), the scene's tabs and views switch, nothing in it writes, and the page scrolls
 * past it. The phone gets a picture that opens the demo, never the frame.
 */
import { test, expect, type Page, type Frame } from '@playwright/test';
import fs from 'node:fs';

const sv = (page: Page) => page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));

test('hjälten på datorn: knappen öppnar ett eget blad på ritytan, inget att skriva först', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  await page.goto('/');
  const cta = page.getByTestId('landing-hero-cta');
  await expect(cta).toHaveText('Rita upp bostaden');
  await expect(page.getByPlaceholder(/måla om/i)).toHaveCount(0);
  await cta.click();
  await page.waitForURL(/\/projects\/.*tab=spaceplanner/);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  // Straight to the sheet: no guide to click away, the empty view offers drawing and dropping a plan.
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText('Rita ett rum, eller släpp en ritning här')).toBeVisible();
  await expect(page.getByTestId('editor-v2-canvas')).not.toHaveAttribute('data-view-only', 'true');
  await expect(page.getByText('Min ritning', { exact: true }).first()).toBeVisible();
});

test('hjälten på telefonen: Lägg in planritningen öppnar filväljaren, sedan rollen, sedan Nytt projekt med bilden (ux-rond 13 nov)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sv(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Här bor renoveringen.');
  await expect(page.getByText(/Lägger du in planritningen räknas mängderna fram/)).toBeVisible();
  // The hero never asks a phone to draw; the FAQ further down may still mention drawing on a computer.
  await expect(page.locator('section').first().getByText(/Rita upp bostaden/)).toHaveCount(0);
  await expect(page.getByTestId('landing-hero-cta')).toHaveText('Lägg in planritningen');
  // The button asks for the plan first: no role question before a file is chosen.
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('landing-hero-cta').click();
  await (await chooser).setFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await page.getByText('Hemägare', { exact: true }).first().click();
  await expect(page.getByTestId('new-project-card')).toBeVisible({ timeout: 25000 });
  // The plan she picked is in the card, not lost on the way.
  // (The guest's "keep your file" row shows only when a file came along; Renaida's reading is AI and is not asserted.)
  await expect(page.getByText(/Din fil sparas bara med ett konto/).first()).toBeVisible({ timeout: 25000 });
});

test('scenen: ritningen, Vägg, 3D och fyra flikar, och inget skrivs', async ({ page }) => {
  // The whole tour, 3D included: past the 30 s default once the client view no longer stopped it half way.
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.method() !== 'HEAD' && r.method() !== 'OPTIONS' && /\/rest\/v1\//.test(r.url())) writes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 25000 });
  // The plan may be changed in the scene (4 nov); what it never does is write.
  await expect(stage.getByTestId('editor-v2-canvas')).not.toHaveAttribute('data-view-only', 'true');

  // Vägg with nothing marked opens a room's wall, not a toast asking for a target.
  await stage.getByTestId('stage-view-elevation').click();
  await expect(stage.getByText(/Vägg \d+ av \d+/)).toBeVisible({ timeout: 15000 });
  await expect(stage.getByTestId('elevation-import-open')).toHaveCount(0);

  await stage.getByTestId('stage-view-3d').click();
  await expect(stage.getByTestId('stage-view-3d')).toHaveAttribute('aria-pressed', 'true');
  await stage.getByTestId('stage-view-floor').click();
  await expect(stage.getByTestId('editor-v2-canvas')).toBeVisible();

  await stage.getByTestId('stage-tab-rooms').click();
  await expect(stage.getByTestId('stage-panel-rooms').getByText('Vardagsrum').first()).toBeVisible({ timeout: 15000 });
  // The read-only budget counts each krona once: the agreed jobs equal the total, the ÄTA stands on its own line.
  await stage.getByTestId('stage-tab-budget').click();
  const budget = stage.getByTestId('stage-panel-budget');
  await expect(budget.getByText('Tillägg', { exact: true })).toBeVisible({ timeout: 15000 });
  // The plan in the scene may change, its prices may not: said before anyone expects them to move.
  await expect(stage.getByTestId('stage-budget-note')).toContainText('ändras inte när du ändrar ritningen');
  // Kundpris and the jobs' line agree (beslut 4 nov § 1 took away the third, Spenderat-era, figure).
  await expect(budget.getByText('134 000 kr')).toHaveCount(2);
  await stage.getByTestId('stage-tab-purchases').click();
  await expect(stage.getByTestId('stage-panel-purchases').getByText(/inköp/i).first()).toBeVisible({ timeout: 15000 });
  // The client sees the jobs: the list used to be empty for every client (it asked for tasks.deleted_at, which does not exist).
  await stage.getByTestId('stage-tab-customer').click();
  await expect(stage.getByTestId('stage-panel-customer').getByText(/tidslinje/i).first()).toBeVisible({ timeout: 15000 });
  // Which jobs are shown moves with the date; the point is that the list is not empty. Since the client view became
  // "Så går det" the jobs are buttons with their status, not list items.
  await expect(stage.getByTestId('stage-panel-customer').getByRole('button', { name: /(Att göra|Pågår|Klar[at]?)$/ }).first()).toBeVisible({ timeout: 15000 });

  // Rum → a room card puts the room on the plan.
  await stage.getByTestId('stage-tab-rooms').click();
  await stage.getByTestId('stage-panel-rooms').getByText('Vardagsrum').first().click();
  await expect(stage.getByTestId('stage-tab-drawing')).toHaveAttribute('aria-selected', 'true');
  // The room's panel opens, without a link to a room page the scene does not have.
  await expect(stage.getByTestId('stage-details-panels').getByText('Vardagsrum').first()).toBeVisible({ timeout: 10000 });
  await expect(stage.getByTestId('room-floor-room-page')).toHaveCount(0);
  // The room leads to its money: its jobs with the agreed price (blind review 3 nov).
  await stage.getByTestId('stage-details-panels').getByText('Arbeten i rummet').click();
  await expect(stage.getByTestId('room-jobs-lines')).toContainText('Slipning och lackning av golv');
  await expect(stage.getByTestId('room-jobs-lines')).toContainText('18 000 kr');

  expect(writes, writes.join('\n')).toEqual([]);
});

/** Drags the wall `wallId` in the scene `dx` screen pixels sideways, through the real pointer. */
async function dragStageWall(page: Page, wallId: string, dx: number) {
  const frameEl = page.getByTestId('landing-stage');
  await frameEl.scrollIntoViewIfNeeded();
  const frame = page.frames().find((f) => f.url().includes('/embed/stage'));
  if (!frame) throw new Error('no scene frame');
  const { view, wall } = await frame.evaluate((id) => {
    const d = (window as unknown as { __rfEditorDebug: { getView: () => { zoom: number; panX: number; panY: number }; getShapes: () => { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[] } }).__rfEditorDebug;
    return { view: d.getView(), wall: d.getShapes().find((s) => s.id === id)?.coordinates };
  }, wallId);
  if (!wall) throw new Error(`no wall ${wallId}`);
  const box = await frameEl.boundingBox();
  if (!box) throw new Error('no frame box');
  const x = box.x + ((wall.x1 + wall.x2) / 2) * view.zoom + view.panX;
  const y = box.y + ((wall.y1 + wall.y2) / 2) * view.zoom + view.panY;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + (i * dx) / 10, y);
  await page.mouse.up();
}

// The wall between the hall and the bedroom in the demo flat.
const HALL_BEDROOM_WALL = '8f049b69-fc17-40ee-a83a-a4cb5d8c6e4e';

test('scenen går att ändra: en dragen vägg räknar om golv och vägg, Börja om tar tillbaka, inget skrivs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sv(page);
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.method() !== 'HEAD' && r.method() !== 'OPTIONS' && /\/rest\/v1\//.test(r.url())) writes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  const chain = stage.getByTestId('stage-chain');
  await expect(chain).toContainText('Golv', { timeout: 25000 });
  await expect(stage.getByTestId('stage-invite')).toContainText('dra i en vägg');
  const before = await chain.innerText();
  await expect(stage.getByTestId('stage-chain-delta')).toHaveCount(0);

  await dragStageWall(page, HALL_BEDROOM_WALL, 40);
  // The chain moves under the drawing, and the invite gives way to what happens to the change.
  await expect(stage.getByTestId('stage-chain-delta').first()).toBeVisible();
  await expect(stage.getByTestId('stage-invite')).toHaveCount(0);
  await expect(stage.getByTestId('stage-note')).toContainText('sparas inte');
  // Rum follows the drawing: the bedroom is smaller than its stored 12,3 m².
  await stage.getByTestId('stage-tab-rooms').click();
  await expect(stage.getByTestId('stage-panel-rooms').getByText('Sovrum').first()).toBeVisible({ timeout: 15000 });
  await expect(stage.getByTestId('stage-panel-rooms')).not.toContainText('12,3');
  await stage.getByTestId('stage-tab-drawing').click();

  await stage.getByTestId('stage-start-over').click();
  await expect(stage.getByTestId('stage-chain-delta')).toHaveCount(0);
  expect(await chain.innerText()).toBe(before);
  await expect(stage.getByTestId('stage-invite')).toBeVisible();

  expect(writes, writes.join('\n')).toEqual([]);
});

test('Fortsätt rita i planeraren: den dragna väggen följer med till planeraren, och knappen i hjälten öppnar fortfarande ett eget blad', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sv(page);
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('stage-chain')).toContainText('Golv', { timeout: 25000 });
  // Changing the scene keeps nothing in this browser: the hero's button still opens her own sheet.
  await dragStageWall(page, HALL_BEDROOM_WALL, 40);
  await expect(stage.getByTestId('stage-note')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('rf:planner-draft:v1'))).toBeNull();

  await stage.getByTestId('stage-continue').click();
  await page.waitForURL(/\/projects\/.*tab=spaceplanner/);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  // She is met by her drawing: no intro dialog, no "finns kvar" notice, no install banner (blind review 4 nov).
  await page.waitForTimeout(2500);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText(/finns kvar/)).toHaveCount(0);
  await expect(page.getByText(/Installera Renofine/)).toHaveCount(0);
  const moved = await page.waitForFunction((id) => {
    const d = (window as unknown as { __rfEditorDebug?: { getShapes: () => { id: string; coordinates: { x1: number } }[] } }).__rfEditorDebug;
    const w = d?.getShapes().find((s) => s.id === id);
    return w ? w.coordinates.x1 : null;
  }, HALL_BEDROOM_WALL, { timeout: 15000 });
  // The demo's wall stands at x 510; hers moved right.
  expect(Number(await moved.jsonValue())).toBeGreaterThan(510);
});

/** A DataTransfer holding the broker's three-room picture, built in `where` (the page or the scene's frame). */
async function brokerPicture(where: Page | Frame) {
  const b64 = fs.readFileSync('e2e/fixtures/maklarbild-tre-rum.png').toString('base64');
  return where.evaluateHandle((data) => {
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'maklarbild.png', { type: 'image/png' }));
    return dt;
  }, b64);
}

test('släpp planritningen på startsidan: scenen säger vad som händer, planeraren öppnar ett eget blad med bilden', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sv(page);
  await page.goto('/');
  await expect(page.getByText(/Har du planritningen från mäklaren\? Släpp den på ritningen/)).toBeVisible();
  await page.getByTestId('landing-stage').scrollIntoViewIfNeeded();
  const dt = await brokerPicture(page);
  await page.dispatchEvent('body', 'dragenter', { dataTransfer: dt });
  await page.dispatchEvent('body', 'dragover', { dataTransfer: dt });
  await expect(page.getByTestId('landing-drop-zone')).toContainText('Släpp planritningen här');
  await page.dispatchEvent('body', 'drop', { dataTransfer: dt });

  await page.waitForURL(/\/projects\/.*tab=spaceplanner/);
  await expect(page.getByText('Min ritning', { exact: true }).first()).toBeVisible({ timeout: 15000 });
  // The import's first question is up on the picture, and its one green choice reads the rooms.
  const next = page.getByTestId('layer-next-steps');
  await expect(next).toBeVisible({ timeout: 15000 });
  await expect(next.locator('.bg-primary')).toHaveCount(1);
  await expect(next.locator('.bg-primary')).toContainText('Hämta rummen ur bilden');
});

test('den som inte drar filer väljer planritningen i en filväljare och kommer samma väg', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sv(page);
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('landing-pick-plan').click();
  await (await chooser).setFiles('e2e/fixtures/maklarbild-tre-rum.png');
  await page.waitForURL(/\/projects\/.*tab=spaceplanner/);
  await expect(page.getByTestId('layer-next-steps')).toBeVisible({ timeout: 20000 });
});

test('en planritning släppt rakt i scenens ram går samma väg, ramen öppnar den aldrig själv', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sv(page);
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('stage-chain')).toContainText('Golv', { timeout: 25000 });
  const frame = page.frames().find((f) => f.url().includes('/embed/stage'));
  if (!frame) throw new Error('no scene frame');
  const dt = await brokerPicture(frame);
  await frame.dispatchEvent('body', 'dragover', { dataTransfer: dt });
  await expect(page.getByTestId('landing-drop-zone')).toBeVisible();
  await frame.dispatchEvent('body', 'drop', { dataTransfer: dt });
  await page.waitForURL(/\/projects\/.*tab=spaceplanner/);
  await expect(page.getByTestId('layer-next-steps')).toBeVisible({ timeout: 20000 });
});

test('hjulet över scenen rullar sidan, det fastnar inte i ramen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  await page.goto('/');
  const frame = page.getByTestId('landing-stage');
  await expect(page.frameLocator('[data-testid="landing-stage"]').getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 25000 });
  await page.evaluate(() => window.scrollTo(0, 300));
  const box = await frame.boundingBox();
  if (!box) throw new Error('no frame');
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  const before = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 150);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200);
});

test('telefonen: ingen ram, en bild av ritningen som öppnar exemplet, ingen sidoscroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sv(page);
  await page.goto('/');
  await expect(page.getByTestId('landing-hero-cta')).toBeVisible();
  await expect(page.getByTestId('landing-stage')).toHaveCount(0);
  const picture = page.getByRole('img', { name: /Planritning över Vasastan/ });
  await expect(picture).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await picture.click();
  await page.waitForURL(/\/projects\//, { timeout: 20000 });
});

test('hover-raden: i scenen säger raden vid muspekaren vad rummet är, dess yta och arbeten', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 680 });
  await sv(page);
  await page.goto('/embed/stage');
  const canvas = page.getByTestId('editor-v2-canvas');
  await expect(canvas).toBeVisible({ timeout: 25000 });
  await page.waitForFunction(() => {
    const s = (window as unknown as { __rfEditorDebug?: { getShapes: () => { type: string }[] } }).__rfEditorDebug;
    return !s || s.getShapes().some((x) => x.type === 'room');
  });
  await page.waitForTimeout(800);
  // Over the bedroom's bare floor, between the door and the bed (the example is furnished since 23 nov), wherever
  // the fit put the plan.
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no canvas');
  const spot = await page.evaluate(() => {
    const d = (window as unknown as { __rfEditorDebug: { getShapes: () => { type: string; name?: string; coordinates?: { points?: { x: number; y: number }[] } }[]; getView: () => { zoom: number; panX: number; panY: number } } }).__rfEditorDebug;
    const pts = d.getShapes().find((s) => s.type === 'room' && s.name === 'Sovrum')!.coordinates!.points!;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const v = d.getView();
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * 0.15;
    const y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.6;
    return { x: x * v.zoom + v.panX, y: y * v.zoom + v.panY };
  });
  const row = page.getByTestId('hover-row');
  for (const [dx, dy] of [[0, 0], [6, 10], [-6, -10]]) {
    await page.mouse.move(box.x + spot.x + dx - 2, box.y + spot.y + dy - 2);
    await page.mouse.move(box.x + spot.x + dx, box.y + spot.y + dy);
    if (await row.count()) break;
  }
  await expect(row).toContainText('Sovrum');
  await expect(row).toContainText('m²');
  await expect(row).toContainText('kr');
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.move(box.x + box.width + 40, box.y + 5);
  await expect(row).toHaveCount(0);
});

test('stegen bredvid scenen: ett steg öppnar sin del, en flik i scenen markerar sitt steg', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 25000 });
  // One step open at a time. The drawing's step adds no line of its own: the scene says what to try on it.
  await expect(page.getByTestId('tour-step-plan').getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('tour-try')).toHaveCount(0);
  await expect(stage.getByText(/Prova själv: dra i en vägg/)).toBeVisible();

  await page.getByTestId('tour-step-purchases').getByRole('button').click();
  await expect(stage.getByTestId('stage-tab-purchases')).toHaveAttribute('aria-selected', 'true');
  // "Planerat" in the purchases leads to the budget, here as in the app.
  await stage.getByTestId('stage-panel-purchases').getByRole('button', { name: /Planerat/ }).click();
  await expect(stage.getByTestId('stage-tab-budget')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('tour-step-purchases').getByRole('button').click();
  await expect(page.getByTestId('tour-step-purchases').getByTestId('tour-try')).toBeVisible();

  // The other way: a tab clicked in the scene marks its step in the list.
  await stage.getByTestId('stage-tab-budget').click();
  await expect(page.getByTestId('tour-step-budget').getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('tour-step-purchases').getByRole('button')).toHaveAttribute('aria-expanded', 'false');
  // "Budgeten, rum för rum": the budget shows each room, and a room opens to its jobs.
  const byRoom = stage.getByTestId('budget-by-room');
  await expect(byRoom).toBeVisible({ timeout: 15000 });
  await byRoom.getByText('Badrum').first().click();
  await expect(byRoom.locator('details[open] li').first()).toBeVisible();

  // Rum belongs to the drawing step, and its rooms carry the drawing's area.
  await stage.getByTestId('stage-tab-rooms').click();
  await expect(page.getByTestId('tour-step-plan').getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  await expect(stage.getByTestId('stage-panel-rooms').getByText(/m²/).first()).toBeVisible({ timeout: 15000 });

  // One way in, from the door too.
  await expect(page.getByTestId('landing-door-cta')).toHaveText('Rita upp bostaden');
});

test('ett steg som väljs direkt visar sin del, inte platshållaren', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  // Chosen before the scene has even loaded: the step is not lost, and the scene shows the budget, not the picture of the plan.
  await page.getByTestId('tour-step-budget').getByRole('button').click();
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('stage-tab-budget')).toHaveAttribute('aria-selected', 'true', { timeout: 25000 });
  await expect(page.getByTestId('landing-stage')).toHaveCSS('opacity', '1', { timeout: 4000 });
  await expect(page.getByTestId('tour-step-budget').getByRole('button')).toHaveAttribute('aria-expanded', 'true');
});

test('telefonen: stegen står som lista under bilden och öppnar exemplet i appen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sv(page);
  await page.goto('/');
  await expect(page.getByTestId('tour-step-plan')).toHaveCount(0);
  // Folded like the steps beside the scene: a title opens its step.
  await expect(page.getByRole('button', { name: 'Visa i exemplet' })).toHaveCount(0);
  await page.getByTestId('chain-step-purchases').getByRole('button', { name: /Inköpen/ }).click();
  await page.getByTestId('chain-step-purchases').getByRole('button', { name: 'Visa i exemplet' }).click();
  await page.waitForURL(/tab=purchases/, { timeout: 20000 });
});

test('scenen visar arbetsinstruktioner: lappar i planens marginal och bredvid väggen, och inget skrivs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sv(page);
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.method() !== 'HEAD' && r.method() !== 'OPTIONS' && /\/rest\/v1\//.test(r.url())) writes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('/');
  const stage = page.frameLocator('[data-testid="landing-stage"]');
  await expect(stage.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 25000 });
  // The example carries an instruction in every room (23 nov): past eight they are one numbered list beside the plan.
  const list = stage.getByTestId('instruction-list');
  await expect(list).toBeVisible({ timeout: 10000 });
  await expect(list).toContainText('Eluttag bakom kylen, 300 mm över golv.');
  await expect(stage.getByTestId('instruction-callouts')).toHaveAttribute('data-mode', 'numbered');
  // The wall view shows the notes of the objects on the wall in view, beside the wall.
  const notes = stage.getByTestId('instruction-callout');
  await stage.getByRole('button', { name: 'Vägg' }).first().click();
  await expect(notes.first()).toBeVisible({ timeout: 10000 });
  const onWall = await notes.count();
  // One icon beside the views hides them and shows them again.
  const toggle = stage.getByTestId('instructions-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(notes).toHaveCount(0);
  await toggle.click();
  await expect(notes).toHaveCount(onWall);
  await page.waitForTimeout(1500);
  // Room measures are not written back from the scene (they were, for every visitor, until 16 nov).
  expect(writes, writes.join('\n')).toEqual([]);
});
