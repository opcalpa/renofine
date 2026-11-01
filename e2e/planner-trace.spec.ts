/**
 * Tracing a layer, one confirmed step at a time.
 *
 * The old AI import dropped a whole floor plan into a BRAND NEW plan, saved
 * before you had seen it — undoing meant deleting a plan. A hand sketch is the
 * low-confidence case and needs the opposite: rooms, then walls, then details,
 * each shown on the canvas before the next is offered.
 *
 * The model call is intercepted. This suite is about the staging and the undo
 * behaviour, not about what a vision model happens to return today — and a real
 * call would be slow, costly and non-deterministic.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, countShapes, pinView } from './lib/demoPlanner';
import { serveProjectFiles } from './lib/demoStorage';

/** The demo holds no files since 18 Oct: storage answers with this picture. */
const IMAGE_NAME = '1773321377834-maklarbild.png';
const DEMO_IMAGE = `projects/00000000-0000-0000-0000-000000000001/${IMAGE_NAME}`;

/** Canned analysis in millimetre space: 2 rooms, 3 walls, 1 door. */
const CANNED = {
  rooms: [
    { name: 'Kök', points: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2000 }, { x: 0, y: 2000 }] },
    { name: 'Bad', points: [{ x: 3200, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 2000 }, { x: 3200, y: 2000 }] },
  ],
  walls: [
    { x1: 0, y1: 0, x2: 3000, y2: 0, thickness: 120 },
    { x1: 3000, y1: 0, x2: 3000, y2: 2000, thickness: 120 },
    { x1: 3000, y1: 2000, x2: 0, y2: 2000, thickness: 120 },
  ],
  doors: [{ x: 1500, y: 0, width: 900, height: 100, rotation: 0 }],
  fixtures: [],
};

async function stubVision(page: Page, body: unknown = CANNED): Promise<void> {
  await page.route('**/functions/v1/process-floorplan', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  });
}

async function addLayer(
  page: Page,
  opts: { calibrated?: boolean; x?: number; y?: number } = {},
): Promise<string> {
  return page.evaluate(
    ({ imageUrl, calibrated, x, y }) => {
      const dbg = window.__rfEditorDebug!;
      const shape = dbg.execute('shape.add', {
        shape: {
          type: 'image',
          coordinates: { x, y, width: 620, height: 400 },
          imageUrl,
          imageOpacity: 0.5,
          zIndex: -100,
          // A recorded calibration, so the flow does not warn about an unset
          // scale. The start width proves nothing either way.
          metadata: calibrated ? { scaleCalibrated: true } : {},
        },
      }) as { id: string };
      dbg.select([shape.id]);
      return shape.id;
    },
    { imageUrl: DEMO_IMAGE, calibrated: opts.calibrated ?? true, x: opts.x ?? 0, y: opts.y ?? 0 },
  );
}

/** Total shapes on the plan, of any kind. */
function totalShapes(page: Page): Promise<number> {
  return page.evaluate(() => window.__rfEditorDebug?.getShapes().length ?? 0);
}

/** Room areas by name, as the plan holds them. */
function roomAreas(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => {
    const out: Record<string, number> = {};
    for (const s of window.__rfEditorDebug?.getShapes() ?? []) {
      const shape = s as { type: string; name?: string; area?: number };
      if (shape.type === 'room' && shape.name) out[shape.name] = shape.area ?? 0;
    }
    return out;
  });
}

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

/**
 * What came back for the A1 architect sheet on 2026-10-08: four identical
 * 10 m² squares and the sheet's own frame as a 171 m² "Vardagsrum".
 */
const SCHABLON = {
  rooms: [
    { name: 'Sovrum', points: rect(1000, 1000, 3162, 3162) },
    { name: 'Kök', points: rect(4500, 1000, 3162, 3162) },
    { name: 'Badrum', points: rect(1000, 4500, 3162, 3162) },
    { name: 'Hall', points: rect(4500, 4500, 3162, 3162) },
    { name: 'Vardagsrum', points: rect(300, 200, 15400, 11100) },
  ],
  walls: [
    { x1: 300, y1: 200, x2: 15700, y2: 200, thickness: 150 },
    { x1: 15700, y1: 200, x2: 15700, y2: 11300, thickness: 150 },
  ],
  doors: [],
  fixtures: [],
};

/** "Rita av" sits on the picture itself: select the layer, then its toolbar offers it. */
async function openTrace(page: Page): Promise<void> {
  const layerId = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'image')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), layerId);
  await page.getByTestId('image-trace').click();
  await expect(page.getByTestId('trace-layer-panel')).toBeVisible({ timeout: 20000 });
}

/** The panel must not sit on top of what it is asking you to judge. */
async function panelClearsCanvasCentre(page: Page): Promise<boolean> {
  const panel = await page.getByTestId('trace-layer-panel').boundingBox();
  const canvas = await page.getByTestId('editor-v2-canvas').boundingBox();
  if (!panel || !canvas) return false;
  const centreY = canvas.y + canvas.height / 2;
  return panel.y > centreY;
}

test.describe('Rita av lagret stegvis', () => {
  test.beforeEach(async ({ page }) => {
    await serveProjectFiles(page, [
      { name: IMAGE_NAME, fixture: 'e2e/fixtures/maklarbild-tre-rum.png', mimetype: 'image/png' },
    ]);
  });

  test('lägger in ett slag i taget och frågar mellan varje', async ({ page }) => {
    await stubVision(page);
    await openDemoPlanner(page, { blank: true });
    await addLayer(page);

    const roomsBefore = await countShapes(page, 'room');
    const wallsBefore = await countShapes(page, 'wall');

    await openTrace(page);

    // Steg 1: rum. Ingenting ligger på canvasen förrän man ber om det.
    await expect(page.getByTestId('trace-stage-rooms')).toBeVisible({ timeout: 20000 });
    expect(await countShapes(page, 'room')).toBe(roomsBefore);

    await page.getByTestId('trace-apply').click();
    await expect.poll(async () => countShapes(page, 'room'), { timeout: 10000 }).toBe(roomsBefore + 2);
    // Väggarna har INTE smugit in på köpet.
    expect(await countShapes(page, 'wall')).toBe(wallsBefore);
    // Och man kan faktiskt SE det den frågar om — panelen ligger inte över planen.
    expect(await panelClearsCanvasCentre(page)).toBe(true);

    await page.getByTestId('trace-keep').click();

    // Steg 2: väggar.
    await expect(page.getByTestId('trace-stage-walls')).toBeVisible();
    await page.getByTestId('trace-apply').click();
    await expect.poll(async () => countShapes(page, 'wall'), { timeout: 10000 }).toBe(wallsBefore + 3);
    await page.getByTestId('trace-keep').click();

    // Steg 3: dörrar och fast inredning.
    await expect(page.getByTestId('trace-stage-details')).toBeVisible();
    await page.getByTestId('trace-apply').click();
    await page.getByTestId('trace-keep').click();

    await expect(page.getByTestId('trace-done')).toBeVisible();
  });

  test('"ångra steget" tar bort exakt det steget, inte det föregående', async ({ page }) => {
    await stubVision(page);
    await openDemoPlanner(page, { blank: true });
    await addLayer(page);

    const roomsBefore = await countShapes(page, 'room');
    const wallsBefore = await countShapes(page, 'wall');

    await openTrace(page);

    await expect(page.getByTestId('trace-stage-rooms')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('trace-apply').click();
    await expect.poll(async () => countShapes(page, 'room'), { timeout: 10000 }).toBe(roomsBefore + 2);
    await page.getByTestId('trace-keep').click();

    await expect(page.getByTestId('trace-stage-walls')).toBeVisible();
    await page.getByTestId('trace-apply').click();
    await expect.poll(async () => countShapes(page, 'wall'), { timeout: 10000 }).toBe(wallsBefore + 3);

    await page.getByTestId('trace-discard').click();

    // Väggarna är borta, rummen står kvar — ett steg är ett ångra-steg.
    await expect.poll(async () => countShapes(page, 'wall'), { timeout: 10000 }).toBe(wallsBefore);
    expect(await countShapes(page, 'room')).toBe(roomsBefore + 2);
  });

  test('hoppar över ett slag som modellen inte hittade något av', async ({ page }) => {
    // Inga dörrar eller inredning i svaret — det steget ska inte visas alls.
    await stubVision(page, { ...CANNED, doors: [], fixtures: [] });
    await openDemoPlanner(page, { blank: true });
    await addLayer(page);
    await openTrace(page);

    await expect(page.getByTestId('trace-stage-rooms')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('trace-apply').click();
    await page.getByTestId('trace-keep').click();

    await expect(page.getByTestId('trace-stage-walls')).toBeVisible();
    await page.getByTestId('trace-apply').click();
    await page.getByTestId('trace-keep').click();

    // Rakt till slutet — ingen tom fråga om noll dörrar.
    await expect(page.getByTestId('trace-done')).toBeVisible();
    await expect(page.getByTestId('trace-stage-details')).toBeHidden();
  });

  test('en schablon i stället för en plan avvisas — inget läggs in', async ({ page }) => {
    await stubVision(page, SCHABLON);
    await openDemoPlanner(page, { blank: true });
    await addLayer(page);
    const before = await totalShapes(page);

    await openTrace(page);

    await expect(page.getByTestId('trace-rejected')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('trace-rejected')).toContainText(/kunde inte läsa planen/i);
    // Inget "Lägg in dem?" att trycka på, och ingenting har smugit in.
    await expect(page.getByTestId('trace-apply')).toBeHidden();
    expect(await totalShapes(page)).toBe(before);
    // The way on (blind nybörjare 31 okt: only Stäng): the one primary button starts setting the scale.
    const primary = page.getByTestId('trace-rejected').locator('button.bg-primary');
    await expect(primary).toHaveCount(1);
    await primary.click();
    await expect(page.getByTestId('trace-rejected')).toBeHidden();
    await expect.poll(() => page.evaluate(() => (window.__rfEditorDebug as unknown as { getTool: () => string }).getTool())).toBe('calibrate');
  });

  test('"Ange ett mått" skalar om hela avritningen, och ett Cmd+Z tar tillbaka det', async ({
    page,
  }) => {
    await stubVision(page, { ...CANNED, doors: [] });
    await openDemoPlanner(page, { blank: true });
    // No recorded calibration: the scale is a guess, and the panel must say so.
    const LAYER_X = 300;
    const LAYER_Y = 250;
    await addLayer(page, { calibrated: false, x: LAYER_X, y: LAYER_Y });
    await openTrace(page);

    await expect(page.getByTestId('trace-stage-rooms')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('trace-apply').click();
    await page.getByTestId('trace-keep').click();
    await expect(page.getByTestId('trace-stage-walls')).toBeVisible();
    await page.getByTestId('trace-apply').click();
    await page.getByTestId('trace-keep').click();

    // Not a quiet "done": the next step is giving it a scale.
    await expect(page.getByTestId('trace-set-scale')).toBeVisible();
    await expect(page.getByTestId('trace-done')).toBeHidden();
    const before = await roomAreas(page);
    expect(before['Kök']).toBeCloseTo(6, 1);
    expect(before['Bad']).toBeCloseTo(3.6, 1);
    const guessed = await page.evaluate(() =>
      (window.__rfEditorDebug?.getShapes() ?? []).filter(
        (s) => s.type === 'room' && (s as { metadata?: { scaleGuessed?: boolean } }).metadata?.scaleGuessed,
      ).length,
    );
    expect(guessed).toBe(2);

    await page.getByTestId('trace-set-scale').click();
    await expect
      .poll(async () => page.evaluate(() => window.__rfEditorDebug?.getTool()), { timeout: 5000 })
      .toBe('calibrate');

    // The top wall runs (0,0)→(3000,0) mm in the drawing, placed on the layer.
    await pinView(page);
    const ppm = await page.evaluate(
      () => (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm,
    );
    const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
    const y = LAYER_Y; // the wall's world y at zoom 1 / pan 0
    const x1 = LAYER_X + 500 * ppm;
    const x2 = LAYER_X + 2500 * ppm;
    await page.mouse.click(box.x + x1, box.y + y);
    await page.mouse.click(box.x + x2, box.y + y);

    await expect(page.getByTestId('calibration-editor')).toHaveAttribute('data-mode', 'group');
    await expect(page.getByTestId('calibration-editor')).toContainText(/skala om ritningen/i);
    await page.getByTestId('calibration-input').fill('4000');
    await page.getByTestId('calibration-input').press('Enter');

    // The clicked 2000 mm (as drawn) is really 4000 mm: everything doubles in
    // length, so every area grows by the factor squared.
    const factor = (4000 * ppm) / (x2 - x1);
    await expect
      .poll(async () => (await roomAreas(page))['Kök'], { timeout: 5000 })
      .toBeCloseTo(before['Kök'] * factor * factor, 1);
    const after = await roomAreas(page);
    expect(after['Bad']).toBeCloseTo(before['Bad'] * factor * factor, 1);
    // The guess is gone, and so is the question.
    await expect(page.getByTestId('trace-done')).toBeVisible();

    await page.keyboard.press('Meta+z');
    await expect
      .poll(async () => (await roomAreas(page))['Kök'], { timeout: 5000 })
      .toBeCloseTo(before['Kök'], 2);
    expect((await roomAreas(page))['Bad']).toBeCloseTo(before['Bad'], 2);
  });

  test('utan lager finns ingen Rita av att trycka på', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    await expect(page.getByTestId('image-trace')).toHaveCount(0);
    await expect(page.getByTestId('trace-layer-panel')).toBeHidden();
  });
});
