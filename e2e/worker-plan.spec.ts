/**
 * Hantverkarens karta (avskalningen kort 7): the worker's link opens the whole plan with the planner's own
 * canvas, read-only: walls and the door are drawn, the worker's room is selected, nothing can be changed and
 * the canvas never asks the database (the worker has no login). The edge function's answer is stubbed.
 */
import { test, expect, Page } from '@playwright/test';
import { login } from './helpers/auth';

const SHOTS = process.env.RF_SHOTS;
const PLAN = 'plan-1';
// World units (schema_version null): a bathroom 3 × 2 m beside a kitchen, one door between them.
const room = (id: string, roomId: string, x0: number, x1: number) => ({
  id, shape_type: 'room', plan_id: PLAN, room_id: roomId, color: null, stroke_color: null, schema_version: null,
  shape_data: { points: { points: [{ x: x0 + 5, y: 5 }, { x: x1 - 5, y: 5 }, { x: x1 - 5, y: 195 }, { x: x0 + 5, y: 195 }] }, name: roomId === 'bad' ? 'Badrum' : 'Kök' },
});
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => ({
  id, shape_type: 'wall', plan_id: PLAN, room_id: null, color: null, stroke_color: null, schema_version: null,
  shape_data: { coordinates: { x1, y1, x2, y2 }, thicknessMM: 100, heightMM: 2400 },
});
const planRows = [
  wall('w-n', 0, 0, 600, 0), wall('w-s', 0, 200, 600, 200), wall('w-w', 0, 0, 0, 200), wall('w-e', 600, 0, 600, 200), wall('w-mid', 300, 0, 300, 200),
  {
    id: 'door', shape_type: 'opening', plan_id: PLAN, room_id: null, color: null, stroke_color: null, schema_version: null,
    shape_data: { parentWallId: 'w-mid', positionOnWall: 0.5, openingKind: 'door', metadata: { widthMM: 900, heightMM: 2100 } },
  },
  room('r-bad', 'bad', 0, 300), room('r-kok', 'kok', 300, 600),
];

const task = {
  id: 't1', title: 'Kakla väggarna', description: null, status: 'to_do', progress: 0, checklists: [], photos: [], instructionImages: [], messages: [],
  roomId: 'bad',
  room: { name: 'Badrum', wallSpec: null, floorSpec: null, ceilingSpec: null, joinerySpec: null, dimensions: null, ceilingHeightMm: null, photos: [], materials: [] },
};

async function stub(page: Page) {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.route('**/functions/v1/get-worker-data', (route) =>
    route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        projectName: 'Testprojekt', workerName: 'Snickaren', language: 'sv', welcomeMessage: null, acknowledgedAt: '2026-10-22T08:00:00Z',
        canUploadPhotos: false, canToggleChecklist: false, tasks: [task],
        floorPlan: [{ id: 'r-bad', roomId: 'bad', name: 'Badrum', points: [{ x: 5, y: 5 }, { x: 295, y: 5 }, { x: 295, y: 195 }, { x: 5, y: 195 }], color: '#eef', strokeColor: '#334' }],
        floorPlanImage: null, floorPlanObjects: [], wallObjects: [], wallSurfaces: [], wallNotes: [], wallFinishes: [], myHours: [],
        planRows,
      }),
    })
  );
}

test('hantverkarens karta: hela planen med ritverktygets egen ritare, rummet markerat, inget går att ändra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const shapeReads: string[] = [];
  page.on('request', (r) => r.url().includes('/rest/v1/floor_map_shapes') && shapeReads.push(r.url()));
  await stub(page);
  await page.goto('/w/test-token');

  await page.getByRole('button', { name: 'Öppna ritningen' }).first().click();
  const sheet = page.getByTestId('worker-plan-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId('worker-plan-canvas').locator('canvas').first()).toBeVisible({ timeout: 20000 });

  // The planner's store holds the whole plan, the worker's room selected.
  await expect
    .poll(() => page.evaluate(() => window.__rfEditorDebug?.getShapes().map((s) => s.type).sort().join(',') ?? ''))
    .toBe('opening,room,room,wall,wall,wall,wall,wall');
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual(['r-bad']);
  // Framed on the room: the bathroom (x 5–295) sits in the middle of the screen.
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getView()).then((v) => Math.round(150 * v.zoom + v.panX))).toBe(195);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/worker-plan.png` });

  // Read-only: Delete on the selection removes nothing.
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(8);
  expect(shapeReads).toEqual([]);

  await sheet.getByRole('button', { name: 'Stäng' }).click();
  await expect(sheet).toBeHidden();
});

// "Visa som" (Cowork 5 nov): the owner's preview has the same "Öppna ritningen", and closing it gives the
// planner's store back as it was, so the owner's own drawing never holds the preview's plan.
const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test('Visa som: ägaren öppnar samma ritning som hantverkaren, och ritningen i appen är orörd efteråt', async ({ page }) => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.setTimeout(90_000);
  const { signIn, ensureProject } = await import('../evals/lib/rag-env.mjs');
  const { sb, profileId } = await signIn('pro');
  const projectId = await ensureProject(sb, profileId, 'RAG-eval A');
  await stub(page);
  await login(page, PRO_EMAIL, PRO_PASSWORD);
  await page.goto(`/projects/${projectId}?tab=sharing`);

  await page.getByRole('combobox').filter({ hasText: /Kundvy|Client view/ }).click();
  await page.getByRole('option', { name: /En hantverkare|A tradesperson/ }).click();
  await page.getByTestId('worker-open-plan').first().click();
  const sheet = page.getByTestId('worker-plan-sheet');
  await expect(sheet.getByTestId('worker-plan-canvas').locator('canvas').first()).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug?.getShapes().length ?? 0)).toBe(8);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/worker-plan-view-as.png` });

  await page.getByTestId('worker-plan-close').click();
  await expect(sheet).toBeHidden();
  // The owner's own drawing, opened in the app without a reload: none of the preview's plan in it.
  await page.getByText(/^(Ritning|Drawing)$/).first().click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__rfEditorDebug?.getShapes().filter((s) => ['r-bad', 'r-kok', 'w-mid', 'door'].includes(s.id)).length)).toBe(0);
});
