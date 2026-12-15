/**
 * Fotona rättar det planen inte kan säga (photos-correct-the-plan, steg 1): the plan has Gotlandsgatan's dining table
 * square, the photos say "runt matbord". The flow asks once, with the photo, and the primary answer makes the drawn
 * table round; the size stays. The model call is a fixed reply (read-room-photos has its own eval).
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { removeKeptRoomPhotos } from './helpers/roomPhotos';
import { signIn } from '../evals/lib/rag-env.mjs';
test.skip(!process.env.E2E_PRO_EMAIL || !process.env.E2E_PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');

const color = (hex: string, name: string) => ({ hex, name, certainty: 'sure' });
const ANSWER = {
  room: { planRoom: 'Vardagsrum', alternatives: [], use: 'vardagsrum', why: 'soffa, matbord' },
  floor: { material: 'wood_parquet', pattern: 'straight', color: color('#C49A66', 'ek'), certainty: 'sure' },
  walls: { finish: 'paint', height: 'unknown', color: color('#B7C2B0', 'grågrön'), aboveColor: null },
  ceiling: { color: color('#F6F4EF', 'vit') },
  worktop: null,
  cabinetFronts: null,
  items: [{ label: 'runt matbord i trä', libraryId: 'furniture_dining_table', count: 1, keep: 'twin' }],
  connections: [],
  questions: [],
};

test.use({ viewport: { width: 390, height: 844 } });
test('a table the photos show round is asked about once, and Gör det runt makes the drawn table round', async ({ page }) => {
  test.setTimeout(150_000);
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: runt bord ur fotona', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Vardagsrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 4000 }, { x: 0, y: 4000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Vardagsrum', points: { points } } });
    const at = [{ x: 2500, y: 2000 }, { x: 2510, y: 2010 }];
    const { data: table } = await sb
      .from('floor_map_shapes')
      .insert({
        project_id: p.id,
        plan_id: plan.id,
        shape_type: 'freehand',
        schema_version: 2,
        shape_data: {
          name: 'Matbord',
          points: { points: at },
          coordinates: { points: at },
          objectCategory: 'furniture',
          metadata: { isUnifiedObject: true, unifiedObjectId: 'furniture_dining_table', placementX: 2500, placementY: 2000, depth: 900, scale: 1, elevationBottom: 0, elevationHeight: 740 },
        },
      })
      .select('id')
      .single();

    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: ANSWER, model: 'fixed' }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);

    await page.getByTestId('room-photos-open').click({ timeout: 45_000 });
    await page.getByTestId('add-phone-shoot').click();
    await page.getByTestId('room-photos-input').setInputFiles(['public/landing/stage-plan.webp']);
    const primary = page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ });
    await expect(primary).toHaveText(/(Läs|Read) 1/);
    await expect(async () => {
      await primary.click();
      await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 40_000 });

    // The rows, then the one question: the photo shows a round table, the drawing has it square.
    await primary.click();
    await expect(page.getByText(/(Fotot visar ett runt matbord|The photo shows a round dining table)/i)).toBeVisible();
    await expect(primary).toHaveText(/(Gör det runt|Make it round)/);
    await page.screenshot({ path: 'test-results/room-photos-round-question.png' });
    await primary.click();
    await expect(page.getByText(/Vardagsrum (är klart|is done)/)).toBeVisible();

    await expect
      .poll(async () => {
        const { data } = await sb.from('floor_map_shapes').select('shape_data').eq('id', table.id).single();
        const m = (data?.shape_data as { metadata?: { form?: string; depth?: number } }).metadata;
        return [m?.form, m?.depth];
      }, { timeout: 20_000 })
      .toEqual(['round', 900]);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});
