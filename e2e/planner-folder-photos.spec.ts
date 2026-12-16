/**
 * A home's folder let go in the planner (BACKLOG folder-picks-the-best-photos-2026-12-16): the drawing is told from
 * the photos without a question, the photos are chosen room by room, and only the chosen ones are read. The two
 * model calls are answered here. RF_HOME_DIR = a folder of real photos (RF_HOME_PICKS = the saved answer of
 * evals/run-photo-pick.mjs for it, in file order): the same walk, with pictures worth looking at in RF_SHOTS.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const SHOTS = process.env.RF_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

/** Pictures no two alike, with a photo's many tones: coarse random patches, smoothed, with grain. */
async function homeFolder(page: Page, count: number): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-hem-'));
  fs.mkdirSync(path.join(dir, 'Hemmet', 'Bilder'), { recursive: true });
  const pictures = await page.evaluate((n) => Array.from({ length: n }, () => {
    const small = document.createElement('canvas');
    small.width = 12;
    small.height = 9;
    const s = small.getContext('2d')!;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) {
      s.fillStyle = `rgb(${Array.from({ length: 3 }, () => 30 + Math.floor(Math.random() * 190)).join(',')})`;
      s.fillRect(x, y, 1, 1);
    }
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 675;
    const g = c.getContext('2d')!;
    g.drawImage(small, 0, 0, 900, 675);
    const d = g.getImageData(0, 0, 900, 675);
    for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] += Math.random() * 24 - 12;
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  }), count);
  pictures.forEach((b64, i) => fs.writeFileSync(path.join(dir, 'Hemmet', 'Bilder', `${String(i + 1).padStart(3, '0')}.jpg`), Buffer.from(b64, 'base64')));
  fs.copyFileSync('e2e/fixtures/maklarbild-tre-rum.png', path.join(dir, 'Hemmet', 'planritning.png'));
  return path.join(dir, 'Hemmet');
}

interface Asked { batches: number[]; folders: (string | undefined)[]; read: number }

async function answers(page: Page, opts: { pickFails?: boolean; noAccount?: boolean } = {}): Promise<Asked> {
  const asked: Asked = { batches: [], folders: [], read: 0 };
  const saved = process.env.RF_HOME_PICKS ? (JSON.parse(fs.readFileSync(process.env.RF_HOME_PICKS, 'utf8')) as { picks: { n: number; room: string; shows: string }[] }).picks : null;
  await page.route('**/functions/v1/pick-room-photos', async (route) => {
    const body = route.request().postDataJSON() as { rooms: { name: string }[]; photos: { folder?: string; name: string }[] };
    asked.batches.push(body.photos.length);
    asked.folders.push(body.photos[0].folder);
    if (opts.noAccount) return route.fulfill({ status: 401, json: { error: 'sign in first' } });
    if (opts.pickFails) return route.fulfill({ status: 500, json: { error: 'nej' } });
    await new Promise((r) => setTimeout(r, 300));
    const names = body.rooms.map((r) => r.name);
    await route.fulfill({
      json: {
        picks: body.photos.map((p, i) => {
          const s = saved?.[Number(/(\d+)\./.exec(p.name)?.[1] ?? 0) - 1];
          if (s) return { n: i + 1, room: names.includes(s.room) ? s.room : names.find((n) => n.startsWith(s.room.slice(0, 4))) ?? 'okänt', shows: s.shows };
          // Two rooms share the photos; every seventh is the facade.
          return i % 7 === 6 ? { n: i + 1, room: 'okänt', shows: 'none' } : { n: i + 1, room: names[i % 2], shows: i % 3 ? 'part' : 'room' };
        }),
      },
    });
  });
  await page.route('**/functions/v1/read-room-photos', (route) => {
    asked.read++;
    return route.fulfill({ status: 500, json: { error: 'not asked in this test' } });
  });
  return asked;
}

test('en mapp med ritning och foton: ingen fråga, de bästa per rum väljs, bara de läses', async ({ page }) => {
  test.setTimeout(180_000);
  const asked = await answers(page);
  await openDemoPlanner(page);
  const home = process.env.RF_HOME_DIR ?? (await homeFolder(page, 40));
  const photos = fs.readdirSync(process.env.RF_HOME_DIR ?? path.join(home, 'Bilder')).filter((f) => /\.jpe?g$/i.test(f)).length;
  await page.getByTestId('tool-import-drawing').click();
  await shot(page, '1-lagg-in');
  await expect(page.getByTestId('underlay-picker').locator('button.bg-primary')).toHaveCount(1);
  await page.getByTestId('underlay-picker-folder-file').setInputFiles(home);

  const sheet = page.getByTestId('add-sheet');
  await expect(sheet).toBeVisible({ timeout: 60_000 });
  await expect(sheet.getByTestId('add-sheet-heap-drawing')).toContainText('1 ritning');
  await expect(sheet.getByTestId('add-sheet-heap-photos')).toContainText(`${photos} foton av rum`);
  await expect(sheet.getByTestId('add-sheet-heap-photos')).toContainText('De bästa av varje rum');
  await shot(page, '2-sorterat');
  await sheet.locator('button.bg-primary').click();

  const pick = page.getByTestId('photo-pick');
  await expect(page.getByTestId('photo-picking').or(pick)).toBeVisible({ timeout: 20_000 });
  await shot(page, '3-tittar');
  await expect(pick).toBeVisible({ timeout: 60_000 });
  expect(asked.batches.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(photos);
  expect(Math.max(...asked.batches)).toBeLessThanOrEqual(30);
  if (!process.env.RF_HOME_DIR) expect(asked.folders[0]).toBe('Bilder');
  await page.waitForTimeout(400);
  await shot(page, '4-vi-valde');
  const title = await pick.locator('h2').innerText();
  const [, n, of] = /Vi valde (\d+) av (\d+) bilder/.exec(title)!.map(Number);
  expect(of).toBe(photos);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(photos);

  // One more is taken in from a room's other photos, and the button counts it.
  const room = pick.getByTestId('photo-pick-room').first();
  await room.getByRole('button', { name: 'Visa alla' }).click();
  await room.locator('[data-testid="photo-pick-toggle"][aria-pressed="false"]').first().click();
  const read = pick.getByTestId('photo-pick-read');
  await expect(read).toContainText(`Läs ${n + 1} bilder`);
  await expect(pick.locator('button.bg-primary')).toHaveCount(1);
  await shot(page, '5-en-till');
  // The demo saves nothing, and says so once: never as a fault.
  await page.waitForTimeout(3500);
  await expect(page.getByText('Kunde inte spara planritningen')).toHaveCount(0);
  await read.click();
  await expect.poll(() => asked.read, { timeout: 60_000 }).toBeGreaterThanOrEqual(n + 1);
});

test('utan konto: fotona väntar vid ritningen med vägen till ett, och läsningen låtsas aldrig gå', async ({ page }) => {
  test.setTimeout(180_000);
  const asked = await answers(page, { noAccount: true });
  await openDemoPlanner(page);
  const home = await homeFolder(page, 14);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-folder-file').setInputFiles(home);
  await expect(page.getByTestId('add-sheet')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('add-sheet').locator('button.bg-primary').click();

  const card = page.getByTestId('later-photos');
  await expect(card).toContainText('Spara ritningen, så läser vi dina 14 foton', { timeout: 60_000 });
  await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
  expect(asked.read).toBe(0);
  await shot(page, '8-utan-konto');
  await card.locator('button.bg-primary').click();
  await expect(page.getByTestId('save-drawing-email')).toBeVisible();
  await shot(page, '9-spara');
  // Changed her mind: the photos are still there.
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
});

test('samma mapp som zip; går bilderna inte att sortera rum för rum läses de skarpaste, aldrig allt', async ({ page }) => {
  test.setTimeout(180_000);
  await answers(page, { pickFails: true });
  await openDemoPlanner(page);
  const home = await homeFolder(page, 50);
  const zip = path.join(path.dirname(home), 'Hemmet.zip');
  execFileSync('zip', ['-rq', zip, 'Hemmet'], { cwd: path.dirname(home) });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles(zip);
  const sheet = page.getByTestId('add-sheet');
  await expect(sheet.getByTestId('add-sheet-heap-photos')).toContainText('50 foton av rum', { timeout: 60_000 });
  await sheet.locator('button.bg-primary').click();
  const pick = page.getByTestId('photo-pick');
  await expect(pick).toBeVisible({ timeout: 60_000 });
  await expect(pick.locator('h2')).toHaveText('Vi valde 40 av 50 bilder');
  await expect(pick).toContainText('gick inte att sortera');
  await shot(page, '6-utan-rum');
});

test.describe('telefon', () => {
  test.skip(!process.env.E2E_PRO_EMAIL || !process.env.E2E_PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  test.use({ viewport: { width: 390, height: 844 } });
  test('många foton ur telefonen: samma urval, bilderna går att trycka på och knappen står kvar längst ner', async ({ page }) => {
    test.setTimeout(180_000);
    await answers(page);
    const { sb, profileId } = await signIn('pro');
    const { data: p } = await sb.from('projects').insert({ name: 'e2e: många foton, telefon', owner_id: profileId, status: 'active' }).select('id').single();
    try {
      const { data: plan } = await sb.from('floor_map_plans').insert({ project_id: p.id, name: 'Plan 1', is_default: true }).select('id').single();
      for (const [i, name] of ['Vardagsrum', 'Sovrum', 'Kök', 'Badrum', 'Hall'].entries()) {
        const x = i * 4200;
        const points = [{ x, y: 0 }, { x: x + 4000, y: 0 }, { x: x + 4000, y: 3000 }, { x, y: 3000 }];
        await sb.from('floor_map_shapes').insert({ project_id: p.id, plan_id: plan.id, shape_type: 'room', schema_version: 2, shape_data: { name, points: { points } } });
      }
      await login(page, process.env.E2E_PRO_EMAIL!, process.env.E2E_PRO_PASSWORD!);
      const dir = process.env.RF_HOME_DIR ?? path.join(await homeFolder(page, 20), 'Bilder');
      const files = fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).map((f) => path.join(dir, f));
      await page.goto(`/projects/${p.id}?tab=spaceplanner&subtab=floorplan`);
      await page.getByTestId('room-photos-open').click({ timeout: 45_000 });
      await page.getByTestId('add-phone-file').setInputFiles(files);
      await expect(page.getByTestId('photo-pick')).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(400);
      await shot(page, '7-telefon');
      const read = (await page.getByTestId('photo-pick-read').boundingBox())!;
      expect(read.y + read.height).toBeLessThanOrEqual(844);
      expect((await page.getByTestId('photo-pick-toggle').first().boundingBox())!.width).toBeGreaterThanOrEqual(36);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    } finally {
      for (const t of ['floor_map_shapes', 'rooms', 'floor_map_plans']) await sb.from(t).delete().eq('project_id', p.id);
      await sb.from('projects').delete().eq('id', p.id);
    }
  });
});
