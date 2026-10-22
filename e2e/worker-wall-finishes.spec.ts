/**
 * The wall's band reaches the worker as text (BACKLOG surfaces-and-objects-in-all-three-views): the room's
 * instructions list each wall face, "Vägg mot Kök: kakel till 2 050 mm, ovanför målat NCS S 0502-Y", in the
 * worker's language. The edge function's answer is stubbed here (no database): its wall rows are built by
 * the real extractWallSideFinishes, so the test covers the server's shape and the worker's screen together.
 */
import { test, expect, Page } from '@playwright/test';
import { extractWallSideFinishes } from '../supabase/functions/get-worker-data/wallRoomResolution';

const SHOTS = process.env.PHASE_SHOTS;

const box = (y0: number, y1: number) => [{ x: 0, y: y0 }, { x: 300, y: y0 }, { x: 300, y: y1 }, { x: 0, y: y1 }];
const rooms = [
  { id: 's-bad', roomId: 'bad', name: 'Badrum', points: box(5, 200), color: '#eef', strokeColor: '#334' },
  { id: 's-kok', roomId: 'kok', name: 'Kök', points: box(-5, -300), color: '#efe', strokeColor: '#343' },
];
const walls = [
  {
    id: 'w1',
    shape_type: 'wall',
    shape_data: {
      coordinates: { x1: 0, y1: 0, x2: 300, y2: 0 },
      thicknessMM: 100,
      sides: { front: { lower: { material: 'tile', heightMM: 2050 }, paint: { code: 'NCS S 0502-Y' } } },
    },
  },
];

const task = {
  id: 't1',
  title: 'Kakla väggarna',
  description: null,
  status: 'to_do',
  progress: 0,
  checklists: [],
  photos: [],
  instructionImages: [],
  messages: [],
  roomId: 'bad',
  room: { name: 'Badrum', wallSpec: null, floorSpec: null, ceilingSpec: null, joinerySpec: null, dimensions: null, ceilingHeightMm: null, photos: [], materials: [] },
};

async function stubWorkerData(page: Page, language: string) {
  await page.addInitScript((lang) => localStorage.setItem('i18nextLng', lang), language);
  await page.route('**/functions/v1/get-worker-data', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        projectName: 'Testprojekt',
        workerName: 'Snickaren',
        language,
        welcomeMessage: null,
        acknowledgedAt: '2026-10-22T08:00:00Z',
        canUploadPhotos: false,
        canToggleChecklist: false,
        tasks: [task],
        floorPlan: rooms,
        floorPlanImage: null,
        floorPlanObjects: [],
        wallObjects: [],
        wallSurfaces: [],
        wallNotes: [],
        wallFinishes: extractWallSideFinishes(walls, rooms, ['bad', 'kok']),
        myHours: [],
      }),
    })
  );
}

test('arbetarvyn: väggens kakelband står som text i rummets instruktion', async ({ page }) => {
  await stubWorkerData(page, 'sv');
  await page.goto('/w/test-token');
  const list = page.getByTestId('worker-wall-finishes').first();
  await expect(list).toBeVisible();
  await expect(list).toContainText('Väggarna');
  await expect(list).toContainText(/Vägg mot Kök: kakel till 2\s050 mm, ovanför målat NCS S 0502-Y/);
  if (SHOTS) await list.screenshot({ path: `${SHOTS}/B-2-arbetarvy-vaggar-efter.png` });
});

test('arbetarvyn på polska: samma rad med arbetarens ord', async ({ page }) => {
  await stubWorkerData(page, 'pl');
  await page.goto('/w/test-token');
  const list = page.getByTestId('worker-wall-finishes').first();
  await expect(list).toContainText(/Ściana przy pomieszczeniu Kök: płytki do 2\s?050 mm, powyżej malowane NCS S 0502-Y/);
});
