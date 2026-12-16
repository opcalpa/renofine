/**
 * import-questions-on-canvas: after an import, the plan asks only where the
 * reader was unsure — here a room the drawing gave no name and a box in the
 * bathroom it could not classify. One at a time, the thing framed on the plan,
 * the reader's guess first (Enter takes it). A plan it is sure of asks nothing.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

type Shape = { id: string; type: string; name?: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []) as unknown as Shape[]);

async function importPdf(page: Page, file: string) {
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles(file);
  await expect(page.getByTestId('vector-import-dialog')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  // Blind review 18 Oct: at 1280×800 the buttons lay below the dialog's edge with nothing saying it scrolls.
  const box = await page.getByTestId('vector-import-confirm').boundingBox();
  expect(box && box.y + box.height <= (page.viewportSize()?.height ?? 0)).toBe(true);
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
}

/** Walls and furnishings stages, if the import landed in stages: say yes to each. */
async function acceptStages(page: Page) {
  const panel = page.getByTestId('import-stages-panel');
  for (let i = 0; i < 6 && (await panel.isVisible()); i++) {
    const buttons = panel.getByRole('button');
    const primary = panel.locator('button.bg-primary').first();
    if (await primary.isVisible()) await primary.click();
    else await buttons.last().click();
    await page.waitForTimeout(200);
  }
}

test('importen frågar om rummet utan namn och rutan den inte känner igen, en i taget, gissningen först', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);

  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('import-questions-count')).toContainText('1 av 2');
  await expect(panel).toContainText('Vad är det här för rum');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-question-room.png` });
  // The hall is 11.9 m² but 1.8 m wide: the guess is a hall, and Enter takes it.
  await expect(page.getByTestId('import-questions-panel').locator('[data-testid^="import-question-choice-"]').first()).toHaveAttribute('data-testid', 'import-question-choice-hall');
  // The panel is the import's dock at the left edge, not a modal over the plan (import-review-dock).
  expect((await panel.boundingBox())!.x).toBeLessThanOrEqual(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Enter');
  const hall = (await shapes(page)).find((s) => s.type === 'room' && s.name === 'Hall');
  expect(hall, 'the room is named by the answer').toBeTruthy();
  expect(hall!.metadata?.roomType).toBe('hall');

  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');
  await expect(panel).toContainText('Vad står här');
  // In a bathroom the choices are a bathroom's.
  await expect(page.getByTestId('import-question-choice-plumbing_shower')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-question-fixture.png` });
  await page.getByTestId('import-question-choice-plumbing_shower').click();
  await expect(panel).toBeHidden();
  await expect(page.getByText('Klart. Det jag kände igen ligger på planen')).toBeVisible();
  const shower = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'plumbing_shower');
  expect(shower, 'the box became a shower').toBeTruthy();
});

test('en ritning importen är säker på frågar ingenting', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-tre-rum.pdf');
  await acceptStages(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('import-questions-panel')).toBeHidden();
});

test('rummets eget namn skrivs i fältet, och Föregående visar svaret och låter det bytas', async ({ page }) => {
  // import-questions-v2 punkt 2+3 (Fable 18 okt): chips are the SORT, the field takes the drawing's own word.
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);

  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('import-questions-prev')).toBeDisabled();
  await expect(panel).toContainText('Namnet och sorten hamnar på rummet');
  const field = page.getByTestId('import-question-name');
  await field.fill('Korridor');
  await field.press('Enter');
  let room = (await shapes(page)).find((s) => s.type === 'room' && s.name === 'Korridor');
  expect(room, 'the typed name is the room’s').toBeTruthy();
  expect(room!.metadata?.roomType, '"Korridor" is a hall by the room record’s own rule').toBe('hall');

  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-question-back-available.png` });
  await page.getByTestId('import-questions-prev').click();
  await expect(page.getByTestId('import-questions-count')).toContainText('1 av 2');
  await expect(field).toHaveValue('Korridor');
  await expect(page.getByTestId('import-question-choice-hall')).toHaveAttribute('aria-pressed', 'true');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-question-back.png` });

  // A chip with the name still typed: the chip sets the sort, the name stays.
  await page.getByTestId('import-question-choice-storage').click();
  room = (await shapes(page)).find((s) => s.id === room!.id);
  expect(room!.name).toBe('Korridor');
  expect(room!.metadata?.roomType).toBe('storage');

  // Back again, clear the name, pick a chip: its word becomes the name.
  await page.getByTestId('import-questions-prev').click();
  await field.fill('');
  await page.getByTestId('import-question-choice-bedroom').click();
  room = (await shapes(page)).find((s) => s.id === room!.id);
  expect(room!.name).toBe('Sovrum');
  expect(room!.metadata?.roomType).toBe('bedroom');
  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');

  // Blind review 19 okt: forward from an answered question keeps the answer (it used to be "Hoppa över").
  await page.getByTestId('import-questions-prev').click();
  await expect(page.getByTestId('import-question-skip')).toHaveCount(0);
  await page.getByTestId('import-question-forward').click();
  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');
  room = (await shapes(page)).find((s) => s.id === room!.id);
  expect(room!.name).toBe('Sovrum');
  await page.getByTestId('import-questions-prev').click();
  await expect(page.getByTestId('import-question-skipped')).toHaveCount(0);
  await expect(page.getByTestId('import-question-choice-bedroom')).toHaveAttribute('aria-pressed', 'true');
});

test('dialogen visar skalan och knappen Visa på planen, och rummen på planen frågas först: fel skala går tillbaka, Ta bort allt tar bort', async ({ page }) => {
  // import-questions-v2 punkt 5 (Fable 18 okt): the dialog confirms no list; the plan shows what was found.
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  const before = (await shapes(page)).length;
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-fragor.pdf');
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(dialog.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  await expect(dialog.getByTestId('vector-import-findings')).toHaveCount(0);
  const primary = dialog.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAttribute('data-testid', 'vector-import-confirm');
  await expect(primary).toHaveText('Visa på planen');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-dialog-show-on-plan.png` });
  await primary.click();
  await expect(dialog).toBeHidden({ timeout: 15000 });

  const panel = page.getByTestId('import-stages-panel');
  await expect(panel.getByTestId('import-stage-rooms')).toContainText('Stämmer rummen?');
  await expect(panel.locator('button.bg-primary')).toHaveAttribute('data-testid', 'import-stage-rooms-keep');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-stage-rooms.png` });
  await panel.getByTestId('import-stage-rooms-rescale').click();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await shapes(page)).length).toBe(before);
  // Back in the dialog with the scales to choose from.
  await expect(dialog.getByTestId('vector-import-scale')).toBeVisible({ timeout: 30000 });
  await dialog.getByTestId('vector-import-confirm').click();
  await expect(panel.getByTestId('import-stage-rooms')).toBeVisible({ timeout: 15000 });
  await panel.getByTestId('import-stage-rooms-remove').click();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await shapes(page)).length).toBe(before);
  await expect(page.getByTestId('import-questions-panel')).toBeHidden();
});

test('samma ritning en gång till ersätter den första i stället för att lägga en till, och ingen grön knapp syns medan den läses', async ({ page }) => {
  // cowork-ritning-in-2026-10-16 punkt 1 + import-gate-findings punkt 4.
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  const rooms = async () => (await shapes(page)).filter((s) => s.type === 'room').length;
  await importPdf(page, 'e2e/fixtures/vektorplan-tre-rum.pdf');
  await page.waitForTimeout(500);
  const once = await rooms();
  expect(once).toBeGreaterThan(0);

  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('button.bg-primary')).toHaveCount(0);
  await expect(dialog.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  await expect(dialog.getByRole('button', { name: 'Fel skala? Välj en annan' })).toBeVisible();
  // Blind review 19 okt: replacing is the default when the drawing is already here, not a new plan.
  // The demo cannot make plans, so it does not offer one.
  await expect(dialog.getByTestId('vector-import-new-plan')).toHaveCount(0);
  // Since twin-drawings-accumulate the same file is first a new version of itself: read again, nothing changes.
  await expect(dialog.getByTestId('plan-revision-yes')).toBeChecked();
  await expect(dialog.getByTestId('plan-revision-summary')).toContainText('inget ändras');
  // Said no to that, replacing the one already here is the default.
  await dialog.getByTestId('plan-revision-no').click();
  if (await dialog.getByTestId('vector-import-mode-whole').isVisible()) await dialog.getByTestId('vector-import-mode-whole').click();
  await expect(dialog.getByTestId('vector-import-replace')).toHaveAttribute('data-state', 'checked');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-replace-earlier.png` });
  await dialog.getByTestId('vector-import-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });
  await expect.poll(rooms).toBe(once);
});

test('Formen är fel: rummet får hörn, ett hörn som dras mot en vägg fäster på dess insida, ytan ändras, Klar går vidare', async ({ page }) => {
  // import-questions-v2 punkt 4 (Fable + Carl 18 okt: hörngrepp, ingen pensel).
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);
  const panel = page.getByTestId('import-questions-panel');
  await expect(panel).toBeVisible({ timeout: 10000 });
  const roomId = await page.evaluate(() => window.__rfEditorDebug!.getUi().questionTarget as string);
  const before = (await shapes(page)).find((s) => s.id === roomId) as unknown as { area: number; coordinates: { points: { x: number; y: number }[] } };

  await page.getByTestId('import-question-reshape').click();
  await expect(page.getByTestId('import-question-shaping')).toContainText('Dra i hörnen');
  const room = (await shapes(page)).find((s) => s.id === roomId)!;
  expect(room.metadata?.manualShape).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/import-question-reshape.png` });

  // Drag the first corner 400 mm inwards, then back out towards the wall it came from: it lands on the wall's inside.
  const pts = before.coordinates.points;
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const p0 = pts[0];
  const toScreen = (x: number, y: number) =>
    page.evaluate(({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    }, { x, y });
  const from = await toScreen(p0.x, p0.y);
  const inward = await toScreen(p0.x + (cx - p0.x) * 0.3, p0.y + (cy - p0.y) * 0.3);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(inward.x, inward.y, { steps: 8 });
  await page.mouse.up();
  const moved = (await shapes(page)).find((s) => s.id === roomId) as unknown as { area: number; coordinates: { points: { x: number; y: number }[] } };
  expect(moved.area).toBeLessThan(before.area);

  // Back to near where it was: it snaps to the inner corner (the room's original corner, at the walls' inside).
  const near = await toScreen(p0.x + (cx - p0.x) * 0.03, p0.y + (cy - p0.y) * 0.03);
  const at = await toScreen(moved.coordinates.points[0].x, moved.coordinates.points[0].y);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(near.x, near.y, { steps: 8 });
  await page.mouse.up();
  const snapped = (await shapes(page)).find((s) => s.id === roomId) as unknown as { area: number; coordinates: { points: { x: number; y: number }[] } };
  const q = snapped.coordinates.points[0];
  expect(Math.hypot(q.x - p0.x, q.y - p0.y)).toBeLessThan(1);

  // Back to the same question: the room still needs its name (blind review 19 okt).
  await page.getByTestId('import-question-shape-done').click();
  await expect(page.getByTestId('import-questions-count')).toContainText('1 av 2');
  await expect(page.getByTestId('import-question-choice-hall')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');
  expect((await shapes(page)).find((s) => s.id === roomId)?.name).toBe('Hall');
});

test('två importer av samma ritning syns i Lager med klockslag, så det går att se vilken som är vilken', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-tre-rum.pdf');
  await page.waitForTimeout(1100);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(dialog.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  await dialog.getByTestId('plan-revision-no').click();
  if (await dialog.getByTestId('vector-import-mode-whole').isVisible()) await dialog.getByTestId('vector-import-mode-whole').click();
  await dialog.getByTestId('vector-import-replace').click();
  await dialog.getByTestId('vector-import-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });
  await acceptStages(page);
  await page.keyboard.press('Escape');
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();
  const listed = page.getByTestId('imported-drawing');
  await expect(listed).toHaveCount(2);
  await expect(listed.first()).toContainText(/kl\. \d\d[:.]\d\d/);
});

test('dubbelklick på kanten lägger till ett hörn, dubbelklick på ett hörn tar bort det (Carl 19 okt)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);
  await expect(page.getByTestId('import-questions-panel')).toBeVisible({ timeout: 10000 });
  const roomId = await page.evaluate(() => window.__rfEditorDebug!.getUi().questionTarget as string);
  await page.getByTestId('import-question-reshape').click();
  type Room = { area: number; coordinates: { points: { x: number; y: number }[] } };
  const room = async () => (await shapes(page)).find((s) => s.id === roomId) as unknown as Room;
  const toScreen = (x: number, y: number) =>
    page.evaluate(({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    }, { x, y });
  const before = await room();
  const [a, b] = before.coordinates.points;
  const mid = await toScreen((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.dblclick(mid.x, mid.y);
  await expect.poll(async () => (await room()).coordinates.points.length).toBe(before.coordinates.points.length + 1);
  // A corner on a straight edge leaves the area as it was.
  expect(Math.abs((await room()).area - before.area)).toBeLessThan(0.05);

  const added = (await room()).coordinates.points[1];
  const at = await toScreen(added.x, added.y);
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(async () => (await room()).coordinates.points.length).toBe(before.coordinates.points.length);
});

test('"Formen är fel" och Klar utan att flytta ett hörn lämnar rummet som det var (blind granskning 19 okt)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);
  await expect(page.getByTestId('import-questions-panel')).toBeVisible({ timeout: 10000 });
  const roomId = await page.evaluate(() => window.__rfEditorDebug!.getUi().questionTarget as string);
  const meta = async () => ((await shapes(page)).find((s) => s.id === roomId) as unknown as { metadata?: { manualShape?: boolean } }).metadata ?? {};
  const before = await meta();
  await page.getByTestId('import-question-reshape').click();
  await expect.poll(async () => (await meta()).manualShape).toBe(true);
  await page.getByTestId('import-question-shape-done').click();
  await expect.poll(async () => !!(await meta()).manualShape).toBe(!!before.manualShape);
});

test('"Det här är inget rum" tar bort ytan och går vidare; ett rum som raderas på planen tar sin fråga med sig (blind granskning 3)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, 'e2e/fixtures/vektorplan-fragor.pdf');
  await acceptStages(page);

  const panel = page.getByTestId('import-questions-panel');
  await expect(page.getByTestId('import-questions-count')).toContainText('1 av 2', { timeout: 10000 });
  const asked = (await shapes(page)).filter((s) => s.type === 'room' && s.metadata?.importUnnamed).map((s) => s.id);
  expect(asked.length).toBe(1);
  await page.getByTestId('import-question-not-a-room').click();
  await expect(page.getByTestId('import-questions-count')).toContainText('2 av 2');
  expect((await shapes(page)).some((s) => s.id === asked[0]), 'the area is gone').toBe(false);
  // Undo brings it back.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await shapes(page)).some((s) => s.id === asked[0])).toBe(true);

  // The box asked about now is deleted on the plan: the panel does not stay asking about nothing.
  const box = (await shapes(page)).find((s) => s.metadata?.fixtureKind === 'object');
  expect(box).toBeTruthy();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), box!.id);
  await page.keyboard.press('Delete');
  await expect(panel).toBeHidden();
});
