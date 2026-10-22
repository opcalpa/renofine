/**
 * Plan rev B ovanpå rev A (twin-drawings-accumulate): the architect sends a
 * new version of the plan you imported, named and adjusted. Reading it in
 * keeps your room names and the wall you moved, and brings what is new.
 *
 * Fixtures: evals/fixtures/make-vector-plan-pdf.mjs, rev A plain, rev B with
 * `--rev-b` (BAD 300 mm wider, a new wall with a door splits FÖRRÅD off
 * SOVRUM). Runs as a guest on the demo, like planner-vector-import.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const REV_A = 'e2e/fixtures/vektorplan-rev-a.pdf';
const REV_B = 'e2e/fixtures/vektorplan-rev-b.pdf';

interface Shape {
  id: string;
  type: string;
  name?: string;
  coordinates: { x1?: number; y1?: number; x2?: number; y2?: number };
  metadata?: { origin?: { drawingId: string; rev: number } };
}

const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []) as unknown as Shape[]);
const rooms = async (page: Page) => (await shapes(page)).filter((s) => s.type === 'room').map((s) => s.name).sort();

async function importPdf(page: Page, file: string) {
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles(file);
  await expect(page.getByTestId('vector-import-dialog')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('1:50', { timeout: 30000 });
}

test('en ny version av planen behåller namnen och väggen du flyttade, och lägger in det nya', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await importPdf(page, REV_A);
  // A first import asks nothing about versions.
  await expect(page.getByTestId('plan-revision')).toHaveCount(0);
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  await expect.poll(() => rooms(page), { timeout: 10000 }).toEqual(['BAD', 'HALL', 'KÖK', 'SOVRUM']);

  // The user names a room and moves the entrance wall 200 mm out, by hand.
  const scale = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm);
  const before = await shapes(page);
  const sovrum = before.find((s) => s.type === 'room' && s.name === 'SOVRUM')!;
  const walls = before.filter((s) => s.type === 'wall');
  const south = walls
    .filter((w) => Math.abs((w.coordinates.y1 ?? 0) - (w.coordinates.y2 ?? 0)) < 1)
    .sort((a, b) => (b.coordinates.y1 ?? 0) - (a.coordinates.y1 ?? 0))[0];
  const southY = south.coordinates.y1!;
  await page.evaluate(
    ({ room, wall, dy }) => {
      const dbg = window.__rfEditorDebug!;
      dbg.execute('shape.update', { id: room, updates: { name: 'Stora sovrummet' } });
      dbg.execute('shape.move', { ids: [wall], dx: 0, dy });
    },
    { room: sovrum.id, wall: south.id, dy: 200 * scale },
  );
  const movedY = (await shapes(page)).find((s) => s.id === south.id)!.coordinates.y1!;
  expect(Math.round((movedY - southY) / scale)).toBe(200);

  // The architect's rev B: the dialog asks if it is a new version, yes chosen, and says what happens in numbers.
  await importPdf(page, REV_B);
  const choice = page.getByTestId('plan-revision');
  await expect(choice).toContainText('Är det en ny version av "vektorplan-rev-a.pdf"?');
  await expect(page.getByTestId('plan-revision-yes')).toBeChecked();
  const summary = page.getByTestId('plan-revision-summary');
  await expect(summary).toContainText('1 ny vägg');
  await expect(summary).toContainText('1 nytt rum');
  // The wall you moved is one rev B leaves where rev A had it: yours stands, said up front, not counted as a clash.
  await expect(choice).toContainText('Det du själv har ändrat står kvar som du gjorde det.');
  await expect(summary).not.toContainText('står kvar');
  // The differences one at a time beside the plan (import-review-dock): ‹ 1 av N ›, → to the next.
  const diffs = page.getByTestId('plan-revision-diffs');
  await expect(diffs.getByTestId('plan-revision-diff-count')).toHaveText(/^1 av \d+$/);
  const firstDiff = await diffs.getByTestId('plan-revision-diff-text').textContent();
  await diffs.getByTestId('plan-revision-diff-next').click();
  await expect(diffs.getByTestId('plan-revision-diff-count')).toHaveText(/^2 av \d+$/);
  await expect(diffs.getByTestId('plan-revision-diff-text')).not.toHaveText(firstDiff ?? '');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The one primary button is the one that updates the plan.
  const confirm = page.getByTestId('vector-import-confirm');
  await expect(confirm).toHaveText('Uppdatera planen');
  await confirm.click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });

  const after = await shapes(page);
  expect(after.filter((s) => s.type === 'room').map((s) => s.name).sort()).toEqual(['BAD', 'FÖRRÅD', 'HALL', 'KÖK', 'Stora sovrummet']);
  expect(after.find((s) => s.id === sovrum.id)?.name, 'the named room is the same room').toBe('Stora sovrummet');
  expect(after.find((s) => s.id === south.id)?.coordinates.y1, 'the wall you moved stays where you put it').toBeCloseTo(movedY, 3);
  // The new wall between SOVRUM and FÖRRÅD, at y 2760 mm on the sheet: 2760 mm below the north wall's centreline.
  const north = Math.min(...after.filter((s) => s.type === 'wall').map((w) => Math.min(w.coordinates.y1!, w.coordinates.y2!)));
  const newWall = after.find((s) => s.type === 'wall' && Math.abs(s.coordinates.y1! - s.coordinates.y2!) < 1 && Math.abs((s.coordinates.y1! - north) / scale - 2760) < 30);
  expect(newWall, 'the new wall is there').toBeTruthy();
  expect(newWall?.metadata?.origin?.rev).toBe(2);
  expect(after.filter((s) => s.type === 'wall').length).toBeGreaterThan(walls.length);

  // One Ångra takes the whole new version back.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => rooms(page)).toEqual(['BAD', 'HALL', 'KÖK', 'Stora sovrummet']);
});
