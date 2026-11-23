/**
 * Andrejs rumsbild (Andrej-kortet punkt 2, beslut 19 nov): an instruction's room picture is the room as the sheet
 * draws it, its door with its swing, what stands in it, and every instruction in the room as a number in the order
 * the laps run. The open one is filled; a tap on another number opens that instruction. The edge function's answer
 * is stubbed, as in worker-plan.spec.ts.
 */
import { test, expect, Page } from '@playwright/test';

const PLAN = 'plan-1';
// World units (schema_version null): a bathroom 3 × 2 m beside a kitchen, one door between them, a WC in the bath.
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
  {
    id: 'wc', shape_type: 'freehand', plan_id: PLAN, room_id: 'bad', color: null, stroke_color: null, schema_version: null,
    shape_data: { name: 'WC', rotation: 90, coordinates: { points: [{ x: 60, y: 150 }] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'plumbing_toilet', placementX: 60, placementY: 150, scale: 1, rotation: 90 } },
  },
  room('r-bad', 'bad', 0, 300), room('r-kok', 'kok', 300, 600),
];

const task = {
  id: 't1', title: 'Kakla väggarna', description: null, status: 'to_do', progress: 0, checklists: [], photos: [], instructionImages: [], messages: [],
  roomId: 'bad',
  room: {
    name: 'Badrum', wallSpec: null, floorSpec: null, ceilingSpec: null, joinerySpec: null, dimensions: null, ceilingHeightMm: null, photos: [], materials: [],
    planNotes: [{ kind: 'wall', text: 'Kakel från golv till tak.', roomId: 'bad', wallId: 'w-w', wallLine: { x1: 0, y1: 0, x2: 0, y2: 200 }, wallLengthMM: 2000 }],
  },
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
        floorPlanImage: null,
        floorPlanObjects: [{
          id: 'wc', drawingObjectId: 'wc', roomId: 'bad', taskId: null, x: 60, y: 150, category: 'plumbing', subtype: 'plumbing_toilet', title: 'WC',
          installStatus: 'planned', productLink: null, quantity: null, notes: 'Flytta WC:n 200 mm mot väggen.',
        }],
        wallObjects: [], wallSurfaces: [], wallNotes: [], wallFinishes: [], myHours: [],
        planRows,
      }),
    })
  );
}

test('hantverkarens rumsbild: dörren med slag, saken i rummet, instruktionerna numrerade och tryckbara', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stub(page);
  await page.goto('/w/test-token');

  const lap = page.getByTestId('worker-instruction-lap').first();
  const sheet = lap.getByTestId('worker-room-sheet');
  await expect(sheet).toBeVisible({ timeout: 20000 });
  await expect(lap.getByTestId('worker-lap-counter')).toHaveText('1 av 2');
  // The wall's note first: its wall lit, its number filled.
  // Lit only where it faces the bath (y 5–195 of 0–200), a vertical line: zero wide, so attached, not "visible".
  const lit = lap.getByTestId('worker-lap-focus-wall');
  await expect(lit).toBeAttached();
  const [y1, y2] = await lit.evaluate((l) => [Number(l.getAttribute('y1')), Number(l.getAttribute('y2'))]);
  expect(y1).toBeGreaterThan(0);
  expect(y2 / y1).toBeCloseTo(39, 0);
  await expect(lap.getByTestId('worker-room-sheet-number-open')).toHaveText('1');
  // The door's swing is drawn (a dashed arc), the WC's outline with it.
  expect(await sheet.locator('path[stroke-dasharray]').count()).toBeGreaterThan(0);
  expect(await sheet.locator('path').count()).toBeGreaterThan(10);

  // A tap on the WC's number opens its instruction.
  const wc = lap.getByTestId('worker-room-sheet-number');
  await expect(wc).toHaveText('2');
  const box = (await wc.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(lap.getByTestId('worker-lap-counter')).toHaveText('2 av 2');
  await expect(lap.getByTestId('worker-lap-text')).toHaveText('Flytta WC:n 200 mm mot väggen.');
  await expect(lap.getByTestId('worker-room-sheet-number-open')).toHaveText('2');
});
