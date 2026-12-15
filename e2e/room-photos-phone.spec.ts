/**
 * Foton fyller rummet on a phone (BACKLOG photos-fill-the-room-2026-11-26): photograph the room, confirm,
 * answer, and the room is drawn. The model call is answered by a fixed reply (read-room-photos is gated
 * by its own eval), so this proves the flow and what lands in the drawing. Always clicks the one primary
 * button, the way a first-time user goes. Throwaway project on the e2e Pro account, removed after.
 */
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { removeKeptRoomPhotos } from './helpers/roomPhotos';
import { signIn } from '../evals/lib/rag-env.mjs';
test.skip(!process.env.E2E_PRO_EMAIL || !process.env.E2E_PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');

const color = (hex: string, name: string, certainty = 'likely') => ({ hex, name, certainty });
const ANSWER = {
  room: { planRoom: 'Sovrum', alternatives: [], use: 'sovrum', why: 'säng' },
  floor: { material: 'wood_parquet', pattern: 'herringbone', color: color('#C49A66', 'ek'), certainty: 'sure' },
  walls: { finish: 'paint', height: 'unknown', color: color('#EEEBE3', 'bruten vit', 'guess'), aboveColor: null },
  ceiling: { color: color('#F6F4EF', 'vit') },
  worktop: null,
  cabinetFronts: null,
  items: [
    { label: 'dubbelsäng', libraryId: 'furniture_bed_double', count: 1, keep: 'twin' },
    { label: 'flyttkartong', libraryId: 'none', count: 3, keep: 'clutter' },
    { label: 'element', libraryId: 'hvac_radiator', count: 1, keep: 'twin' },
  ],
  connections: [{ toRoom: 'okänt', kind: 'glass_partition', where: 'till höger om dörren' }],
  questions: [],
};

/** "Hemmet som lista" is a row in the filter menu since 15 dec (it was the button Lager). */
async function openHomeList(page: Page) {
  await page.getByTestId('sheet-picker').click({ timeout: 45_000 });
  await page.getByTestId('layers-toggle').click();
}

test.describe('phone', () => {
test.use({ viewport: { width: 390, height: 844 } });
test('photos of a room become its floor, paint and bed after one confirm and one question', async ({ page }) => {
  test.setTimeout(150_000);
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: foton fyller rummet', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Sovrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points } } });

    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: ANSWER, model: 'fixed' }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);

    await page.getByTestId('room-photos-open').click({ timeout: 45_000 });
    // Lägg in on the phone: photographing the room you stand in is the first choice.
    await page.getByTestId('add-phone-shoot').click();
    await page.getByTestId('room-photos-input').setInputFiles(['public/landing/stage-plan.webp', 'public/landing/stage-plan.webp']);
    const primary = page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ });

    // Läs 2 foton → the rows: floor, walls, ceiling, the bed; the radiator is left to the desktop, the boxes are out.
    await expect(primary).toHaveText(/(Läs|Read) 2/);
    // Until the drawing has loaded its rooms, Läs says so and stays: press again then.
    await expect(async () => {
      await primary.click();
      await expect(page.getByTestId('room-photos-row')).toHaveCount(4, { timeout: 3000 });
    }).toPass({ timeout: 40_000 });
    await expect(page.getByText(/(ritas på datorn|drawn on a computer)/)).toBeVisible();
    await page.screenshot({ path: 'test-results/room-photos-rows.png' });

    // Tillbaka keeps the photos; forward again.
    await page.getByTestId('room-photos-back').click();
    await expect(primary).toHaveText(/(Läs|Read) 2/);
    await primary.click();
    await expect(page.getByTestId('room-photos-row')).toHaveCount(4);

    // Ta med 4 → the near-white question → Bruten vit (primary) → the room is done.
    await expect(primary).toHaveText(/(Ta med|Include) 4/);
    await primary.click();
    await expect(page.getByText(/(Vit eller bruten vit|White or off-white)/)).toBeVisible();
    await page.screenshot({ path: 'test-results/room-photos-question.png' });
    await primary.first().click();
    // The glass partition the plan lacks: a reminder on the room, drawn on the desktop.
    await expect(page.getByText(/(glaspartiet|glass partition)/)).toBeVisible();
    await page.getByTestId('room-photos-conn-add').click();
    await expect(page.getByText(/Sovrum (är klart|is done)/)).toBeVisible();
    // The photos stay on the room as its Före (photos-kept-as-before-2026-12-15); the two are one picture, kept once.
    await expect(page.getByTestId('room-photos-kept')).toContainText(/(före-bilder i Sovrum|before photos in Sovrum)/);
    await page.screenshot({ path: 'test-results/room-photos-done.png' });
    await expect
      .poll(async () => (await sb.from('photos').select('kind, source').eq('linked_to_type', 'room').eq('linked_to_id', room.id)).data, { timeout: 20_000 })
      .toEqual([{ kind: 'before', source: 'upload' }]);
    // A project without a cover gets the room's photo as its cover.
    await expect
      .poll(async () => (await sb.from('projects').select('cover_image_url').eq('id', p.id).single()).data?.cover_image_url ?? '', { timeout: 20_000 })
      .toMatch(new RegExp(`^projects/${p.id}/attachments/room/`));

    // What landed: the rooms row has the herringbone parquet, the drawing has the bed.
    await expect
      .poll(async () => (await sb.from('rooms').select('floor_spec, wall_spec').eq('id', room.id).single()).data, { timeout: 20_000 })
      .toMatchObject({ floor_spec: { material: 'parkett', specification: 'fiskben' } });
    // The answer to the last question is the one drawn (Bruten vit), not the photos' first guess.
    await expect
      .poll(async () => {
        const { data } = await sb.from('floor_map_shapes').select('shape_data').eq('project_id', p.id).eq('shape_type', 'room').single();
        const d = data?.shape_data as { wallSurfaceColor?: string; metadata?: { photoReminders?: { kind: string }[] } };
        return [d?.wallSurfaceColor?.toUpperCase(), d?.metadata?.photoReminders?.map((r) => r.kind)];
      }, { timeout: 20_000 })
      .toEqual(['#ECE8DF', ['glass_partition']]);
    // The bed is stood out as a suggestion by the furnishing rule (beslut 11 dec § 6 punkt 2), marked as from the photos.
    await expect
      .poll(async () => {
        const { data } = await sb.from('floor_map_shapes').select('shape_data').eq('project_id', p.id);
        const things = data?.map((s) => (s.shape_data as { metadata?: { unifiedObjectId?: string; source?: string } }).metadata).filter((m) => m?.unifiedObjectId);
        return things?.map((m) => [m!.unifiedObjectId, m!.source]);
      }, { timeout: 20_000 })
      .toEqual([['furniture_bed_double', 'room-photos']]);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});
});

test('desktop: the room panel fills that room from photos without asking which, the bed is set out as a suggestion and can be taken away', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: foton fyller rummet, dator', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Sovrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points } } });
    // The photos think it is another room: from the panel the room is known, so nothing is asked.
    const elsewhere = { ...ANSWER, room: { planRoom: 'okänt', alternatives: ['Sovrum'], use: '', why: '' } };
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: elsewhere }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await openHomeList(page);
    await page.getByText('Sovrum', { exact: true }).last().click();
    await page.getByTestId('room-photos-desktop-open').click();
    await page.getByTestId('room-photos-input').setInputFiles(['public/landing/stage-plan.webp']);
    await page.getByTestId('room-photos-read').click();
    await expect(page.getByTestId('room-photos-row')).toHaveCount(4);
    await page.screenshot({ path: 'test-results/room-photos-desktop.png' });
    await page.getByTestId('room-photos-keep').click();
    await page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ }).first().click();
    await page.getByTestId('room-photos-conn-add').click();
    await page.getByRole('button', { name: /(Resten senare|The rest later)/ }).click();
    await expect(page.getByTestId('room-photos-reminder')).toBeVisible();
    await page.getByTestId('room-photos-section').screenshot({ path: 'test-results/room-photos-section.png' });
    // The bed is stood out as a suggestion; Ta bort takes it away again, and it waits in the room's list.
    await expect(page.getByTestId('room-photos-furnishing')).toContainText('1');
    await page.getByTestId('room-photos-unfurnish').click();
    // Ställ ut puts it on the pointer, a click in the plan stands it there.
    await expect(page.getByTestId('room-photos-thing')).toHaveText(/(Dubbelsäng|Double bed)/i);
    await page.getByTestId('room-photos-set-out').click();
    const canvas = page.locator('canvas').first();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await page.screenshot({ path: 'test-results/room-photos-set-out.png' });
    await expect
      .poll(async () => {
        const { data } = await sb.from('floor_map_shapes').select('shape_data').eq('project_id', p.id);
        return data?.filter((s) => (s.shape_data as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'furniture_bed_double').length;
      }, { timeout: 20_000 })
      .toBe(1);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('desktop: after Fota nästa rum the photos decide the room, not the room the flow was opened from', async ({ page }) => {
  // UX-rond 4 Dec: opened from Sovrum's panel, the next room's photos landed in Sovrum four times out of four.
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: foton, nästa rum', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    for (const [name, x] of [['Sovrum', 0], ['Kök', 5000]] as const) {
      const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name }).select('id').single();
      const points = [{ x, y: 0 }, { x: x + 4000, y: 0 }, { x: x + 4000, y: 3000 }, { x, y: 3000 }];
      await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name, points: { points } } });
    }
    const kitchen = { ...ANSWER, room: { planRoom: 'Kök', alternatives: [], use: 'kök', why: 'bänkskiva' }, items: [], connections: [] };
    let secondRoom = false;
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: secondRoom ? kitchen : ANSWER }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await openHomeList(page);
    await page.getByText('Sovrum', { exact: true }).last().click();
    await page.getByTestId('room-photos-desktop-open').click();
    await page.getByTestId('room-photos-input').setInputFiles(['public/landing/stage-plan.webp']);
    await page.getByTestId('room-photos-read').click();
    await expect(page.getByTestId('room-photos-row')).toHaveCount(4);
    await page.getByTestId('room-photos-keep').click();
    await page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ }).first().click();
    await page.getByTestId('room-photos-conn-add').click();
    secondRoom = true;
    await page.getByTestId('room-photos-next-room').click();
    // Another file name: a photo already read is kept by name and not read again.
    await page.getByTestId('room-photos-input').setInputFiles({ name: 'kok.webp', mimeType: 'image/webp', buffer: readFileSync('public/landing/stage-plan.webp') });
    await page.getByTestId('room-photos-read').click();
    await expect(page.getByTestId('room-photos-why')).not.toHaveText(/(Fotona hör till rummet du valde|room you chose)/);
    await expect(page.locator('[data-testid="room-photos-flow"] h2').first()).toHaveText('Kök');
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('Lägg in: a camera photo and a drawing are sorted, the photo asked once, then each goes its road', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: lägg in', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Sovrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points } } });
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { ...ANSWER, connections: [] } }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);

    // One way in: the sheet says what each kind becomes, and its one primary button picks files.
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    await expect(page.getByTestId('add-examples')).toBeVisible();
    await page.screenshot({ path: 'test-results/add-empty.png' });
    await page.getByTestId('underlay-picker-file').setInputFiles(['e2e/fixtures/kamerafoto-rum.jpg', 'e2e/fixtures/vektorplan-tre-rum.pdf']);

    // The PDF is a drawing without asking; the camera photo is the one question.
    const sheet = page.getByTestId('add-sheet');
    await expect(sheet.getByTestId('add-sheet-unsure')).toBeVisible();
    await expect(sheet.getByTestId('add-sheet-heap-drawing')).toBeVisible();
    await page.screenshot({ path: 'test-results/add-sorted.png' });
    await sheet.getByTestId('add-sheet-unsure-photos').click();
    await expect(sheet.getByTestId('add-sheet-heap-photos')).toBeVisible();
    await sheet.getByTestId('add-sheet-commit').click();

    // Photos first: read at once, no camera step, the room's rows.
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('room-photos-keep').click();
    await page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ }).first().click();
    // The last room handed over ends the flow: Klart, never an empty camera.
    await page.getByTestId('room-photos-finish').click();

    // Then the drawing, down the road it always had.
    await expect(page.getByTestId('vector-import-dialog')).toBeVisible({ timeout: 30_000 });
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('Lägg in: an iPhone photo (HEIC) is read in Chrome, which cannot draw HEIC itself', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: lägg in heic', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Sovrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points } } });
    let sentJpeg = false;
    await page.route('**/functions/v1/read-room-photos', async (route) => {
      const body = route.request().postDataJSON() as { image: string };
      sentJpeg = body.image.startsWith('/9j/'); // base64 of a JPEG's first bytes
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { ...ANSWER, connections: [] } }) });
    });
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    // The Foton tile: photos of a room, nothing asked.
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    await (await chooser).setFiles(['e2e/fixtures/kamerafoto-rum.heic']);
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 45_000 });
    expect(sentJpeg).toBe(true);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('a failed reading keeps the photos: Försök igen reads them again, and Tillbaka leads out', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: försök igen', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name: 'Sovrum', points: { points } } });
    let calls = 0;
    await page.route('**/functions/v1/read-room-photos', (route) =>
      ++calls === 1
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' })
        : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { ...ANSWER, connections: [] } }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    await (await chooser).setFiles(['e2e/fixtures/kamerafoto-rum.jpg']);

    const retry = page.getByTestId('room-photos-read');
    await expect(retry).toHaveText(/(Försök igen|Try again) \(1/, { timeout: 45_000 });
    await expect(retry).toBeInViewport();
    await page.screenshot({ path: 'test-results/room-photos-retry.png' });
    await retry.click();
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 30_000 });

    // Back to the first step, then Tillbaka there leads out of the flow.
    await page.getByTestId('room-photos-back').click();
    await page.getByTestId('room-photos-back').click();
    await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('out of the card before Klart: the plan is as it was, and Fortsätt där du var opens the same rows without reading again', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: fortsätt där du var', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: room } = await sb.from('rooms').insert({ project_id: p.id, name: 'Sovrum' }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', room_id: room.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points }, floorZones: [{ id: 'z1', points, material: 'klinker', pattern: 'tileGrid', tint: '#e0ddd8' }] } });
    let calls = 0;
    await page.route('**/functions/v1/read-room-photos', (route) => {
      calls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { ...ANSWER, connections: [] } }) });
    });
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    await (await chooser).setFiles(['e2e/fixtures/kamerafoto-rum.jpg']);
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 45_000 });
    expect(calls).toBe(1);
    await page.screenshot({ path: 'test-results/room-photos-preview.png' });
    // The walls' colour is ticked: it shows in the plan while confirmed (only the wall view and 3D draw it otherwise).
    await page.getByTestId('room-photos-row').filter({ hasText: /(Väggar|Walls)/ }).first().getByRole('checkbox').click();
    await page.getByTestId('room-photos-row').filter({ hasText: /(Väggar|Walls)/ }).first().getByRole('checkbox').click();
    await page.screenshot({ path: 'test-results/room-photos-look.png' });

    // Out with the cross: what was shown in the plan leaves it, and the reading waits.
    await page.getByTestId('room-photos-close').click();
    await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
    await page.getByRole('button', { name: /(Fortsätt där du var|Continue where you were)/ }).click();
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 15_000 });
    expect(calls).toBe(1);
    // Nothing reached the room while it was only shown.
    expect((await sb.from('rooms').select('floor_spec').eq('id', room.id).single()).data?.floor_spec ?? {}).not.toMatchObject({ material: 'parkett' });

    // Lägg in offers it too, until the room is gone through.
    const primary = page.locator('[data-testid="room-photos-flow"] .bg-primary').filter({ hasText: /\S/ });
    await primary.click();
    await primary.first().click();
    await expect(page.getByText(/Sovrum (är klart|is done)/)).toBeVisible();
    await expect
      .poll(async () => (await sb.from('rooms').select('floor_spec').eq('id', room.id).single()).data, { timeout: 20_000 })
      .toMatchObject({ floor_spec: { material: 'parkett', specification: 'fiskben' } });
    // An import's zone over the whole room is the room's floor: it takes the photos' floor too (Rum 4, 26 nov).
    await expect
      .poll(async () => {
        const { data } = await sb.from('floor_map_shapes').select('shape_data').eq('project_id', p.id).eq('shape_type', 'room').single();
        return (data?.shape_data as { floorZones?: { material?: string }[] })?.floorZones?.map((z) => z.material);
      }, { timeout: 20_000 })
      .toEqual(['parkett']);
    await page.getByTestId('room-photos-finish').click();
    await page.getByTestId('tool-import-drawing').click();
    await expect(page.getByTestId('room-photos-resume')).toHaveCount(0);

    // The same photos again redo nothing: what the plan shows stays a row, unticked, said as already there.
    const again = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    await (await again).setFiles(['e2e/fixtures/kamerafoto-rum.jpg']);
    await expect(page.locator('[data-testid="room-photos-row"][data-same="true"]')).toHaveCount(3, { timeout: 30_000 });
    await expect(page.getByTestId('room-photos-row').first()).toContainText(/(stämmer redan|already matches)/);
    await expect(page.getByTestId('room-photos-keep')).toHaveText(/(Inget nytt|Nothing new)/);
    await page.screenshot({ path: 'test-results/room-photos-again.png' });
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('a room marked on the plan is where the photos go, said with Byt rum; photos that plainly show another ask which', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: markerat rum', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const box = (x: number) => [{ x, y: 0 }, { x: x + 4000, y: 0 }, { x: x + 4000, y: 3000 }, { x, y: 3000 }];
    for (const [name, x] of [['Sovrum', 0], ['Kök', 5000]] as const) {
      await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name, points: { points: box(x) } } });
    }
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { ...ANSWER, connections: [] } }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    const addPhotosWith = async (room: string) => {
      const item = page.getByText(room, { exact: true }).first();
      if (!(await item.isVisible())) await openHomeList(page);
      await item.click();
      await page.getByTestId('tool-import-drawing').click();
      const chooser = page.waitForEvent('filechooser');
      await page.getByTestId('add-tile-photos').click();
      await (await chooser).setFiles(['e2e/fixtures/kamerafoto-rum.jpg']);
    };
    // Marked and seen alike: no question, and the card says why.
    await addPhotosWith('Sovrum');
    await expect(page.getByTestId('room-photos-why')).toContainText(/(Du markerade rummet|You marked the room)/, { timeout: 30_000 });
    await page.getByTestId('room-photos-close').click();
    // Marked Kök, the photos plainly show Sovrum: asked, the marked room first.
    await addPhotosWith('Kök');
    await expect(page.getByText(/(Vilket rum är det här|Which room is this)/)).toBeVisible({ timeout: 30_000 });
    const options = page.locator('[data-testid="room-photos-flow"] button').filter({ hasText: /^(Kök|Sovrum)$/ });
    await expect(options.first()).toHaveText('Kök');
    await expect(page.getByText(/(Du markerade Kök\. Fotona ser ut som Sovrum|You marked Kök\. The photos look like Sovrum)/)).toBeVisible();
    await page.screenshot({ path: 'test-results/room-photos-marked-asks.png' });
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('a bathroom: the floor is set to the walls\' mosaic in one tap, and a ceiling the photos missed is added by hand', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: samma mosaik', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name: 'Badrum', points: { points } } });
    const bath = {
      ...ANSWER,
      room: { planRoom: 'Badrum', alternatives: [], use: 'badrum', why: 'wc' },
      floor: { material: 'stone_tile', pattern: 'tile_grid', color: color('#8A8A86', 'grå'), certainty: 'sure' },
      walls: { finish: 'mosaic', height: 'full', color: color('#CDBBA5', 'varm gråbeige'), aboveColor: null },
      ceiling: { color: null },
      items: [],
      connections: [],
    };
    // The last photo waits until the first are shown: while reading, each read photo says what it was read as.
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    let calls = 0;
    await page.route('**/functions/v1/read-room-photos', async (route) => {
      if (++calls === 3) await held;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: bath }) });
    });
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    const jpg = readFileSync('e2e/fixtures/kamerafoto-rum.jpg');
    await (await chooser).setFiles([1, 2, 3].map((n) => ({ name: `bad-${n}.jpg`, mimeType: 'image/jpeg', buffer: jpg })));
    await expect(page.getByTestId('room-photos-read-row')).toHaveCount(2, { timeout: 30_000 });
    await expect(page.getByTestId('room-photos-read-row').first()).toContainText('Badrum');
    await expect(page.getByTestId('room-photos-read-row').first()).toContainText(/(mosaik på väggarna|mosaic on the walls)/);
    await expect(page.getByTestId('room-photos-reading-rooms')).toHaveText('Badrum (2)');
    await page.screenshot({ path: 'test-results/room-photos-reading.png' });
    release();
    const floor = page.getByTestId('room-photos-row').filter({ hasText: /(Golv|Floor)/ }).first();
    await expect(floor).toBeVisible({ timeout: 30_000 });
    // The strip of photos keeps its height beside the rows.
    expect((await page.getByTestId('room-photos-strip').boundingBox())!.height).toBeGreaterThan(70);
    // A thumbnail opens the photo large (Carl 12 dec); the arrow steps on, Esc closes and the flow stays.
    await page.getByTestId('room-photos-strip').locator('button').first().click();
    await expect(page.getByTestId('photo-zoom')).toBeVisible();
    await expect(page.getByTestId('photo-zoom')).toContainText(/(Foto 1 av 3|Photo 1 of 3)/);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('photo-zoom')).toContainText(/(Foto 2 av 3|Photo 2 of 3)/);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('photo-zoom')).toHaveCount(0);
    await expect(floor).toBeVisible();
    await floor.locator('button').first().click();
    // The sheet stays inside the card on a desktop: its title says what changes, and is not cut off above.
    const title = page.getByTestId('room-photos-sheet-title');
    await expect(title).toHaveText(/(Golv i Badrum|Floor in Badrum)/);
    const card = (await page.getByTestId('room-photos-flow').boundingBox())!;
    expect((await title.boundingBox())!.y).toBeGreaterThanOrEqual(card.y);
    await page.screenshot({ path: 'test-results/room-photos-sheet-desktop.png' });
    await page.getByTestId('room-photos-same-as').click();
    await expect(floor).toContainText(/(Mosaik|Mosaic)/);
    // The ceiling the photos did not see: added from Lägg till något vi missade, then its colour chosen.
    await page.getByTestId('room-photos-add').click();
    await page.getByTestId('room-photos-add-ceiling').click();
    await page.getByTestId('room-photos-palette').locator('button').first().click();
    await expect(page.getByTestId('room-photos-row').filter({ hasText: /(Tak|Ceiling)/ })).toHaveCount(1);
    await page.screenshot({ path: 'test-results/room-photos-same-as.png' });
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('photos of no room (the facade, a door handle) are let go at the end, and never wait again', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: foton utan rum', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name: 'Badrum', points: { points } } });
    const bath = { ...ANSWER, room: { planRoom: 'Badrum', alternatives: [], use: 'badrum', why: 'wc' }, items: [], connections: [], walls: { finish: 'paint', height: 'unknown', color: color('#8A8A86', 'grå', 'sure'), aboveColor: null } };
    const facade = { ...bath, room: { planRoom: 'okänt', alternatives: [], use: '', why: 'fasaden' } };
    let calls = 0;
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: ++calls === 1 ? bath : facade }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    const jpg = readFileSync('e2e/fixtures/kamerafoto-rum.jpg');
    await (await chooser).setFiles([1, 2, 3].map((n) => ({ name: `foto-${n}.jpg`, mimeType: 'image/jpeg', buffer: jpg })));
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 30_000 });
    // Badrum first, the one primary button at each step, until the room is done.
    await page.getByTestId('room-photos-keep').click();
    const roomless = page.getByTestId('room-photos-roomless');
    for (let i = 0; i < 3 && !(await roomless.isVisible()); i++) {
      await page.locator('[data-testid="room-photos-flow"] button.bg-primary').first().click();
      await page.waitForTimeout(300);
    }
    await expect(roomless).toContainText(/2 (foton|photos)/);
    await page.screenshot({ path: 'test-results/room-photos-roomless.png' });
    // Choosing rooms for them is the way in; the room question lets them go too.
    await page.getByTestId('room-photos-next-group').click();
    await page.getByTestId('room-photos-skip-group').click();
    await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
    // Let go is gone through: no "rooms waiting" to come back to.
    await expect(page.getByText(/(rum väntar|rooms? waiting)/i)).toHaveCount(0);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('Klart on the last screen lets the facade go, it never asks which room the facade is (Gotlandsgatan 13 dec)', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: foton utan rum, klart', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const points = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }];
    await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name: 'Badrum', points: { points } } });
    const bath = { ...ANSWER, room: { planRoom: 'Badrum', alternatives: [], use: 'badrum', why: 'wc' }, items: [], connections: [], walls: { finish: 'paint', height: 'unknown', color: color('#8A8A86', 'grå', 'sure'), aboveColor: null } };
    const facade = { ...bath, room: { planRoom: 'okänt', alternatives: [], use: '', why: 'fasaden' } };
    let calls = 0;
    await page.route('**/functions/v1/read-room-photos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: ++calls === 1 ? bath : facade }) }),
    );
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
    await page.getByTestId('tool-import-drawing').click({ timeout: 45_000 });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-tile-photos').click();
    const jpg = readFileSync('e2e/fixtures/kamerafoto-rum.jpg');
    await (await chooser).setFiles([1, 2, 3].map((n) => ({ name: `foto-${n}.jpg`, mimeType: 'image/jpeg', buffer: jpg })));
    await expect(page.getByTestId('room-photos-row').first()).toBeVisible({ timeout: 30_000 });
    // Badrum first, the one primary button at each step, until the room is done.
    await page.getByTestId('room-photos-keep').click();
    const roomless = page.getByTestId('room-photos-roomless');
    for (let i = 0; i < 3 && !(await roomless.isVisible()); i++) {
      await page.locator('[data-testid="room-photos-flow"] button.bg-primary').first().click();
      await page.waitForTimeout(300);
    }
    await expect(roomless).toContainText(/2 (foton|photos)/);
    await page.getByTestId('room-photos-finish').click();
    await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
    // Let go is gone through: no "rooms waiting" to come back to.
    await expect(page.getByText(/(rum väntar|rooms? waiting)/i)).toHaveCount(0);
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});
