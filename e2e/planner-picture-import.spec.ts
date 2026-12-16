/**
 * A broker's plan as a picture (BACKLOG picture-trace-gpt-boxes-killinge-2026-10-19): "Rita av
 * den" reads the rooms the way a PDF read as a picture is read, with the vision model giving only
 * the names, and offers them before anything is added. It used to go to the AI tracer, which
 * drew a grid of boxes ten times too small.
 *
 * Nothing is stored: the upload to storage is refused (the drawing stays in the browser, the
 * app's own fallback) and the name reader answers here, so the demo and the model are untouched.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, clearPlan } from './lib/demoPlanner';

const PICTURE = 'e2e/fixtures/maklarbild-tre-rum.png';
const NAMES = [
  { name: 'Vardagsrum', x: 175, y: 250 },
  { name: 'Sovrum', x: 425, y: 150 },
  { name: 'Kök', x: 425, y: 350 },
];

test('en mäklarbild läses som rum av Renofine, och förslaget läggs in med den enda primärknappen', async ({ page }) => {
  let askedAs: string | undefined;
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', async (route) => {
    const kind = (route.request().postDataJSON() as { kind?: string }).kind;
    if (kind !== 'openings') askedAs = kind;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: NAMES }) });
  });
  await page.route('**/functions/v1/process-floorplan', (route) => route.abort());

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles(PICTURE);

  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  // The one green button is reading the rooms (blind review 3: three alike buttons, no lead); a first-timer clicks it.
  const firstStep = steps.locator('button.bg-primary');
  await expect(firstStep).toHaveCount(1);
  await expect(firstStep).toHaveAttribute('data-testid', 'layer-step-trace');
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/picture-steps.png` });
  await firstStep.click();

  const suggestion = steps.getByTestId('picture-suggestion');
  await expect(suggestion).toBeVisible({ timeout: 20000 });
  expect(askedAs).toBe('picture');
  await expect(suggestion).toContainText('3 rum');
  // No size on the picture: the area is asked once the rooms are on the plan, not before (beslut 5 nov).
  await expect(suggestion).toContainText('frågar jag om ytan');

  // The first-time user clicks the one primary button.
  const primary = steps.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAttribute('data-testid', 'picture-import-confirm');
  await primary.click();

  await expect
    .poll(() => page.evaluate(() => window.__rfEditorDebug?.getShapes().filter((s) => s.type === 'room').length ?? 0), { timeout: 15000 })
    .toBe(3);
  // The picture lies under its rooms once: the layer placed on upload gave way to the import's own.
  const layers = await page.evaluate(() => window.__rfEditorDebug?.getShapes().filter((s) => s.type === 'image').length ?? 0);
  expect(layers).toBe(1);
  // The guess is said where the sizes are read, until a measure is given.
  await expect(page.getByTestId('import-stage-area')).toContainText('Måtten är gissade');
  await page.getByTestId('legend-dock-toggle').click();
  await expect(page.getByTestId('plan-areas-guessed')).toBeVisible();
  await expect(page.getByTestId('plan-areas-floor')).toContainText('≈');
  // Everything kept, it says what it knows, never that all of the drawing came in (ho01 16 dec: a wall and the fridge did not).
  await page.getByTestId('import-stage-rooms-keep').click();
  await expect(page.getByText('Det jag kände igen ligger på planen')).toBeVisible({ timeout: 15000 });
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/picture-done.png` });
});

test('en mäklarbild utan yta: boarean ur annonsen ger rummen rätt storlek', async ({ page }) => {
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: NAMES }) }));
  await page.route('**/functions/v1/process-floorplan', (route) => route.abort());

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles(PICTURE);
  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  await steps.getByTestId('layer-step-trace').click();
  const suggestion = steps.getByTestId('picture-suggestion');
  await expect(suggestion).toBeVisible({ timeout: 20000 });

  await steps.locator('button.bg-primary').click();
  // The rooms lie on the plan at the guessed scale; the dock asks the area beside them.
  const area = page.getByTestId('import-stage-area');
  await expect(area).toBeVisible({ timeout: 15000 });
  await area.getByTestId('import-stage-area-input').fill('60');
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/picture-area.png` });
  await area.getByTestId('import-stage-area-apply').click();

  const m2 = async () =>
    page.evaluate(() => {
      // World units are pixels at the plan's scale: area in m² = units² / pixelsPerMm² / 1e6.
      const ppm = (window.__rfEditorDebug?.getScale() as { pixelsPerMm?: number } | undefined)?.pixelsPerMm ?? 1;
      return (window.__rfEditorDebug?.getShapes() ?? [])
        .filter((s) => s.type === 'room')
        .reduce((sum, s) => {
          const p = (s.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
          let a = 0;
          for (let i = 0; i < p.length; i++) a += p[i].x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * p[i].y;
          return sum + Math.abs(a) / 2 / (ppm * ppm) / 1e6;
        }, 0);
    });
  await expect.poll(m2, { timeout: 15000 }).toBeGreaterThan(50);
  // The area given is said back as the legend measures it.
  await expect(page.locator('[data-sonner-toast]', { hasText: 'Bostaden blev' })).toBeVisible();
  // The trial import that measures the area leaves nothing behind: no second "Bilden ligger under planen".
  await expect(page.getByTestId('layer-next-steps')).toBeHidden();
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/picture-landed.png` });
  expect(await m2()).toBeLessThan(70);
  // Laid in again at the given size: one picture under the rooms, the guess no longer said.
  expect(await page.evaluate(() => window.__rfEditorDebug?.getShapes().filter((s) => s.type === 'image').length ?? 0)).toBe(1);
  await expect(page.getByTestId('import-stage-area')).toBeHidden();
  // Still stage by stage: the walls are asked about after the area too (blind review 5 nov).
  await expect(page.getByTestId('import-stage-rooms-keep')).toBeVisible();
  await page.getByTestId('legend-dock-toggle').click();
  await expect(page.getByTestId('plan-areas-floor')).toBeVisible();
  await expect(page.getByTestId('plan-areas-guessed')).toBeHidden();
});

test('modellens fönster snäpps till väggarna och förslaget säger hur många som kommer med', async ({ page }) => {
  const WINDOWS = [[120, 48, 230, 60], [380, 48, 480, 60], [48, 140, 60, 240], [540, 300, 552, 400], [140, 440, 240, 452]];
  let askedOpenings = false;
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', async (route) => {
    const kind = (route.request().postDataJSON() as { kind?: string }).kind;
    if (kind === 'openings') {
      askedOpenings = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ openings: { doors: [], windows: WINDOWS }, names: [] }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: NAMES }) });
  });
  await page.route('**/functions/v1/process-floorplan', (route) => route.abort());

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles(PICTURE);
  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  await steps.getByTestId('layer-step-trace').click();
  const suggestion = steps.getByTestId('picture-suggestion');
  await expect(suggestion).toBeVisible({ timeout: 20000 });
  expect(askedOpenings).toBe(true);
  // The pixel rules find none of the five; the model's land in their walls. The top right one has no wall in
  // the reading yet (Sovrum's top side is read as no wall: this picture's windows are bare white gaps), hence 4 or 5.
  await expect(suggestion).toContainText(/I väggarna: \d+ dörr(ar)? och [45] fönster/);
});

test('när modellen ser minst tre dörrar är det dess dörrar som läggs in', async ({ page }) => {
  // The picture's two door gaps give the geometry two doors; the model sees those two and a third in the inner
  // wall below them, so three doors in the suggestion means its doors replaced the geometry's.
  const DOORS = [[285, 218, 315, 270], [400, 235, 450, 265], [288, 340, 312, 400]];
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', async (route) => {
    const kind = (route.request().postDataJSON() as { kind?: string }).kind;
    if (kind === 'openings') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ openings: { doors: DOORS, windows: [] }, names: [] }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: NAMES }) });
  });
  await page.route('**/functions/v1/process-floorplan', (route) => route.abort());

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles(PICTURE);
  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  await steps.getByTestId('layer-step-trace').click();
  const suggestion = steps.getByTestId('picture-suggestion');
  await expect(suggestion).toBeVisible({ timeout: 20000 });
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/picture-model-doors.png` });
  await expect(suggestion).toContainText(/I väggarna: 3 dörrar/);
});


test('Treors öppna spis, ritad ihålig, blir en murstock i vardagsrummet (inredning 11/11)', async ({ page }) => {
  // The names the model gave for Treor (evals/corpus/maklarbilder-seeds.json): nothing is asked or stored.
  const treor = [['Matplats', 438, 260], ['Vardagsrum', 625, 354], ['Entré', 1140, 266], ['Balkong', 303, 442], ['Bad', 1063, 422], ['Sovrum 1', 473, 691], ['Sovrum 2', 736, 694], ['Kök', 947, 756]];
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', async (route) => {
    const kind = (route.request().postDataJSON() as { kind?: string }).kind;
    const names = kind === 'openings' ? [] : treor.map(([name, x, y]) => ({ name, x, y }));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names }) });
  });
  await page.route('**/functions/v1/process-floorplan', (route) => route.abort());

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/treor-3-rok.png');
  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  await steps.locator('button.bg-primary').click();
  await expect(steps.getByTestId('picture-suggestion')).toBeVisible({ timeout: 30000 });
  await steps.locator('button.bg-primary').click();
  // The scale is guessed from typical room sizes, so the rooms come first and the rest stage by stage (beslut 5 nov).
  const stages = page.getByTestId('import-stages-panel');
  await stages.getByTestId('import-stage-rooms-keep').click();
  await stages.getByTestId('import-stage-apply').click();

  const objectIds = () =>
    page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []).map((s) => (s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId).filter(Boolean));
  await expect.poll(objectIds, { timeout: 15000 }).toContain('structure_chimney');
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/treor-murstock.png` });
});

test('en mäklarbild utan rumsnamn: väggarna ger rummen, Rum 1–3, och den gröna knappen lägger in dem (blind nybörjare 31 okt)', async ({ page }) => {
  // What the name reader answered in the blind review: 200, no names (the picture writes none).
  await page.route('**/storage/v1/object/project-files/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 403, body: '{"error":"e2e: not stored"}' })
  );
  await page.route('**/functions/v1/read-plan-names', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: [] }) }));
  let traced = false;
  await page.route('**/functions/v1/process-floorplan', (route) => ((traced = true), route.abort()));

  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles(PICTURE);
  const steps = page.getByTestId('layer-next-steps');
  await expect(steps).toBeVisible({ timeout: 20000 });
  await steps.locator('button.bg-primary').click();

  const suggestion = steps.getByTestId('picture-suggestion');
  await expect(suggestion).toBeVisible({ timeout: 20000 });
  await expect(suggestion).toContainText('inga rumsnamn');
  await expect(suggestion).toContainText('3 rum');
  if (process.env.RF_SHOTS) await steps.screenshot({ path: `${process.env.RF_SHOTS}/picture-nameless.png` });
  await steps.locator('button.bg-primary').click();
  await expect
    .poll(() => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'room').map((s) => s.name).sort()), { timeout: 15000 })
    .toEqual(['Rum 1', 'Rum 2', 'Rum 3']);
  expect(traced).toBe(false);
});
