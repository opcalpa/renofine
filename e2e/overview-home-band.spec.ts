/**
 * Översikt opens on the home (BACKLOG photos-kept-as-before-2026-12-15, steg 2): the drawing, the rooms' Före
 * photos, a room tapped shows its photos, and the buttons take you into the drawing. Without a drawing the band
 * takes the listing's link to Lägg in. Throwaway projects on the e2e Pro account, removed after.
 */
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { removeKeptRoomPhotos } from './helpers/roomPhotos';
import { signIn } from '../evals/lib/rag-env.mjs';
test.skip(!process.env.E2E_PRO_EMAIL || !process.env.E2E_PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');

const LISTING = 'https://www.example-maklare.se/objekt/gotlandsgatan-1';

test('the band shows the drawing and the rooms’ Före photos, and opens the drawing', async ({ page }) => {
  test.setTimeout(120_000);
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: bostaden på översikt', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
    const { data: rooms } = await sb.from('rooms').insert([{ project_id: p.id, name: 'Kök' }, { project_id: p.id, name: 'Sovrum' }]).select('id, name');
    const kitchen = rooms!.find((r) => r.name === 'Kök')!;
    const bedroom = rooms!.find((r) => r.name === 'Sovrum')!;
    const rect = (x: number, w: number) => [{ x, y: 0 }, { x: x + w, y: 0 }, { x: x + w, y: 3000 }, { x, y: 3000 }];
    const shapes = await sb.from('floor_map_shapes').insert([
      { project_id: p.id, plan_id: plan!.id, shape_type: 'room', room_id: kitchen.id, schema_version: 2, shape_data: { name: 'Kök', points: { points: rect(0, 3000) } } },
      { project_id: p.id, plan_id: plan!.id, shape_type: 'room', room_id: bedroom.id, schema_version: 2, shape_data: { name: 'Sovrum', points: { points: rect(3000, 4000) } } },
    ]);
    expect(shapes.error).toBeNull();
    const path = `projects/${p.id}/attachments/room/e2e-kok.webp`;
    await sb.storage.from('project-files').upload(path, readFileSync('public/landing/stage-plan.webp'), { contentType: 'image/webp' });
    const photo = await sb.from('photos').insert({ linked_to_type: 'room', linked_to_id: kitchen.id, url: path, kind: 'before', source: 'listing', source_url: LISTING, mime_type: 'image/webp', uploaded_by_user_id: profileId });
    expect(photo.error).toBeNull();

    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}`);
    const band = page.getByTestId('home-band');
    await expect(band).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('home-band-kind')).toHaveText(/^(Före|Before)$/);
    await expect(page.getByTestId('home-band-heading')).toHaveText(/· (alla rum|all rooms)/);
    await expect(band.getByText(/(Från annonsen hos|From the listing at) example-maklare\.se/)).toBeVisible();
    await expect(page.getByTestId('home-band-photos').locator('img')).toHaveCount(1);
    await page.screenshot({ path: 'test-results/home-band-all.png' });

    // A room without photos says so; a photo in Alla rum shows its room.
    await page.getByTestId('home-band-room-Sovrum').click();
    await expect(page.getByTestId('home-band-heading')).toHaveText(/· Sovrum/);
    await expect(band.getByText(/(Inga bilder av rummet här än|No pictures of the room here yet)/)).toBeVisible();
    await band.getByRole('button', { name: /(Alla rum|All rooms)/ }).click();
    await page.getByTestId('home-band-photos').locator('button').first().click();
    await expect(page.getByTestId('home-band-heading')).toHaveText(/· Kök/);
    await page.screenshot({ path: 'test-results/home-band-room.png' });

    // On a phone: the drawing, a strip of photos, one button.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('home-band-open')).toBeVisible();
    // On a phone the band moves down the page, so the one found first may be on its way out.
    await expect(async () => {
      await page.getByTestId('home-band').screenshot({ path: 'test-results/home-band-phone.png', timeout: 3000 });
    }).toPass({ timeout: 15_000 });
    await page.setViewportSize({ width: 1280, height: 720 });

    // Inspiration for Kök: + puts a picture on the kitchen as inspiration, and Alla bilder opens the moodboard.
    await page.getByTestId('home-band-room-Kök').click();
    await expect(page.getByTestId('home-band-heading')).toHaveText(/· Kök/);
    await page.getByTestId('home-band-kind').click();
    await page.getByTestId('home-band-kind-inspiration').click();
    await expect(page.getByTestId('home-band-kind')).toHaveText(/Inspiration/);
    await page.getByTestId('home-band-file').setInputFiles('public/landing/stage-plan.webp');
    await expect
      .poll(async () => (await sb.from('photos').select('kind, linked_to_type, linked_to_id').like('url', `projects/${p.id}/inspiration/%`)).data, { timeout: 30_000 })
      .toEqual([{ kind: 'inspiration', linked_to_type: 'room', linked_to_id: kitchen.id }]);
    await expect(page.getByTestId('home-band-photos').locator('img')).toHaveCount(1);
    await page.getByTestId('home-band-all').click();
    await expect(page.getByTestId('inspiration-section')).toBeVisible();
    // The section follows the band: no kind or room picker of its own.
    await expect(page.getByTestId('photo-filter')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/home-band-inspiration.png', fullPage: true });
    await page.getByTestId('home-band-all').click();
    await page.getByTestId('home-band-kind').click();
    await page.getByTestId('home-band-kind-before').click();

    // Öppna ritningen is the band's one primary button and goes to the drawing.
    await expect(band.locator('button.bg-primary')).toHaveCount(1);
    await band.locator('button.bg-primary').click();
    await expect(page).toHaveURL(/tab=spaceplanner/, { timeout: 15_000 });

    // The moodboard sits in the list of plans and opens the same inspiration pictures large.
    await page.getByTestId('plan-menu-trigger').click({ timeout: 30_000 });
    await page.getByTestId('plan-menu-moodboard').click();
    const board = page.getByTestId('moodboard-dialog');
    await expect(board).toBeVisible();
    await expect(board.getByTestId('inspiration-section')).toBeVisible();
    await page.screenshot({ path: 'test-results/moodboard-dialog.png' });
  } finally {
    await removeKeptRoomPhotos(sb, p.id);
    const added = (await sb.from('photos').select('id, url').like('url', `projects/${p.id}/inspiration/%`)).data ?? [];
    if (added.length) {
      await sb.storage.from('project-files').remove(added.map((a) => a.url));
      await sb.from('photos').delete().in('id', added.map((a) => a.id));
    }
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});

test('without a drawing the band takes the listing’s link into Lägg in', async ({ page }) => {
  test.setTimeout(120_000);
  const { sb, profileId } = await signIn('pro');
  const { data: p } = await sb.from('projects').insert({ name: 'e2e: börja med bostaden', owner_id: profileId, status: 'active' }).select('id').single();
  try {
    await page.route('**/functions/v1/read-listing', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"stub"}' }));
    await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
    await page.goto(`/projects/${p.id}`);
    await expect(page.getByTestId('home-band-empty')).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: 'test-results/home-band-empty.png' });
    await page.getByTestId('home-band-link').fill(LISTING);
    await page.getByTestId('home-band-fetch').click();
    await expect(page).toHaveURL(/tab=spaceplanner/, { timeout: 15_000 });
    // Lägg in opens with the link in it and has already tried it (the stub says no).
    await expect(page.getByTestId('listing-link-input')).toHaveValue(LISTING, { timeout: 30_000 });
    await expect(page.getByTestId('listing-link-status')).toHaveAttribute('role', 'alert', { timeout: 20_000 });
  } finally {
    for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
    await sb.from('projects').delete().eq('id', p.id);
  }
});
