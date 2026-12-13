/**
 * Lägg in from a link (BACKLOG listing-link-to-plan-2026-12-11): the link to a listing is pasted, the floor
 * plan is found among its pictures and goes in first, and the photos wait until the plan has rooms.
 * read-listing is answered here from files (the function fetches other people's sites): by default a small
 * made-up listing of the repo's fixtures, or a saved page with its pictures when RF_LISTING_DIR names a
 * folder holding page.html and img/ (how a new broker's page is tried: save it, run this, look).
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { parseListing } from '../supabase/functions/_shared/listing';
import { signIn } from '../evals/lib/rag-env.mjs';

const DIR = process.env.RF_LISTING_DIR;
const SHOTS = process.env.RF_SHOTS;

/** The listing the mocked function answers with: its facts and, per picture address, the file that holds it. */
function listing(): { facts: Record<string, unknown>; files: Map<string, string> } {
  if (DIR) {
    const pageUrl = fs.readFileSync(path.join(DIR, 'url.txt'), 'utf8').trim();
    const read = parseListing(fs.readFileSync(path.join(DIR, 'page.html'), 'utf8'), pageUrl);
    const onDisk = fs.readdirSync(path.join(DIR, 'img')).sort();
    const files = new Map(read.images.map((u, i) => [u, path.join(DIR, 'img', onDisk[i])]));
    // RF_LISTING_NO_AREA: the same listing as if it stated no living area (the measures are then guessed).
    const facts = { ...read, ...(process.env.RF_LISTING_NO_AREA ? { areaM2: null } : {}) };
    return { facts: { ...facts, images: read.images.map((url) => ({ url, sig: 'x' })) }, files };
  }
  const files = new Map([
    ['https://bilder.example.se/obj/2048_a1.jpg', 'e2e/fixtures/kamerafoto-rum.jpg'],
    ['https://bilder.example.se/obj/2048_plan.png', 'e2e/fixtures/maklarbild-tre-rum.png'],
    ['https://bilder.example.se/obj/2048_a2.jpg', 'e2e/fixtures/kamerafoto-rum.jpg'],
  ]);
  return { facts: { title: 'Storgatan 5', areaM2: 64, rooms: 2, ceilingMm: 2700, images: [...files.keys()].map((url) => ({ url, sig: 'x' })) }, files };
}

async function answerListing(page: Page) {
  const { facts, files } = listing();
  const asked: string[] = [];
  await page.route('**/functions/v1/read-listing', async (route) => {
    const body = route.request().postDataJSON() as { url?: string; image?: string };
    if (body.image) {
      const file = files.get(body.image)!;
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(file) });
    }
    asked.push(body.url ?? '');
    return route.fulfill({ json: facts });
  });
  // A saved listing: what the model answered about the picture is kept beside it and answered again, so two
  // runs differ only in what the code does (the model's doors and windows vary from one asking to the next).
  if (DIR) {
    const kept = path.join(DIR, 'model-answers.json');
    const answers: Record<string, string> = fs.existsSync(kept) ? JSON.parse(fs.readFileSync(kept, 'utf8')) : {};
    await page.route('**/functions/v1/read-plan-names', async (route) => {
      const kind = (route.request().postDataJSON() as { kind?: string }).kind ?? 'names';
      if (!answers[kind]) {
        // Asked as the test account: a guest may ask five times an hour, which a few runs use up.
        const { sb } = await signIn('pro');
        const token = (await sb.auth.getSession()).data.session?.access_token;
        const res = await route.fetch({ headers: { ...route.request().headers(), authorization: `Bearer ${token}` } });
        // The cut-outs (kind 'things') before the function that reads them is deployed: the app keeps the rules'
        // guess when the reading fails, and nothing is kept, so the next run asks again.
        if (!res.ok() && kind === 'things') return route.fulfill({ status: res.status(), contentType: 'application/json', body: await res.text() });
        if (!res.ok()) throw new Error(`read-plan-names ${kind}: ${res.status()} ${await res.text()}`);
        answers[kind] = await res.text();
        fs.writeFileSync(kept, JSON.stringify(answers, null, 1));
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: answers[kind] });
    });
  }
  return { asked, pictures: files.size };
}

test('länken till annonsen: planritningen hittas bland bilderna och går in först, fotona väntar', async ({ page }) => {
  test.setTimeout(DIR ? 300_000 : 120_000);
  const { asked, pictures } = await answerListing(page);
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });

  // The link is one more way in under the file button; the file button stays the dialog's one primary.
  const link = page.getByTestId('listing-link');
  await expect(link).toContainText('Eller klistra in länken till mäklarens annons');
  await expect(page.getByTestId('underlay-picker').locator('button.bg-primary')).toHaveCount(1);
  if (SHOTS) await page.getByTestId('underlay-picker').screenshot({ path: `${SHOTS}/1-lagg-in-med-lank.png` });

  // Words that are not a link: said at once, nothing asked for.
  await page.getByTestId('listing-link-input').fill('Storgatan 5');
  await page.getByTestId('listing-link-fetch').click();
  await expect(page.getByTestId('listing-link-status')).toContainText('ser inte ut som en länk');
  expect(asked).toHaveLength(0);

  await page.getByTestId('listing-link-input').fill('maklare.example.se/bostad/storgatan-5');
  await page.getByTestId('listing-link-fetch').click();

  // The sheet: one drawing, the rest photos, each heap saying what it becomes.
  const sheet = page.getByTestId('add-sheet');
  await expect(sheet).toBeVisible({ timeout: DIR ? 120_000 : 30_000 });
  expect(asked).toEqual(['https://maklare.example.se/bostad/storgatan-5']);
  await expect(sheet.getByTestId('add-sheet-heap-drawing')).toContainText('1 ritning');
  await expect(sheet.getByTestId('add-sheet-heap-photos')).toContainText(`${pictures - 1} foton av rum`);
  await expect(sheet.getByTestId('add-sheet-commit')).toHaveText(`Lägg in ${pictures}`);
  if (SHOTS) await sheet.screenshot({ path: `${SHOTS}/2-sorterat.png` });
  await sheet.getByTestId('add-sheet-commit').click();

  // The plan has no rooms yet: the drawing goes first and the photo reading does not open over it.
  await expect(page.getByTestId('room-photos-flow')).toHaveCount(0);
  await expect(page.getByTestId('later-photos')).toHaveCount(0);
  if (!DIR) return;

  // A saved listing, read for real (model calls): take the green button at each step, as a first-timer would,
  // until the photos are offered; then say what landed.
  const later = page.getByTestId('later-photos');
  for (let step = 3; step < 14 && !(await later.isVisible()); step++) {
    await page.waitForTimeout(2500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${step}-steg.png` });
    const green = page.locator('[data-testid="layer-next-steps"] .bg-primary, [data-testid="vector-import-dialog"] button.bg-primary, [data-testid="picture-suggestion"] button.bg-primary, [data-testid^="import-"] button.bg-primary').first();
    const had = await green.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true).catch(() => false);
    if (!had) break;
    console.log(`steg ${step}: ${(await green.innerText()).replace(/\s+/g, ' ').slice(0, 90)}`);
    await green.click();
  }
  await later.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {});
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/20-foton-vantar.png` });
  await expect(later).toBeVisible();
  const landed = await page.evaluate(() => {
    const shapes = (window.__rfEditorDebug?.getShapes() ?? []) as unknown as { type: string; name?: string; symbolType?: string; objectId?: string; metadata?: Record<string, unknown> }[];
    const count: Record<string, number> = {};
    for (const s of shapes) {
      const m = (s.metadata ?? {}) as { unifiedObjectId?: string; openingType?: string; openingKind?: string };
      const k = s.type === 'room' ? `room:${s.name}` : `${s.type}${m.unifiedObjectId ? `:${m.unifiedObjectId}` : m.openingType || m.openingKind ? `:${m.openingType ?? m.openingKind}` : ''}`;
      count[k] = (count[k] ?? 0) + 1;
    }
    return count;
  });
  console.log('på planen:', JSON.stringify(landed, null, 1));
  // Before the facit: a red facit still shows where every opening landed.
  if (process.env.RF_LISTING_OPENINGS) {
    const openings = await page.evaluate(() => ((window.__rfEditorDebug?.getShapes() ?? []) as unknown as Record<string, unknown>[]).filter((s) => s.type === 'opening' || s.type === 'door' || s.type === 'window').map((s) => JSON.stringify(s).slice(0, 700)));
    console.log(openings.join('\n'));
  }
  // facit.json beside the listing: what a person reads off the plan, so the run is a check and not just a print.
  const facitFile = path.join(DIR, 'facit.json');
  if (fs.existsSync(facitFile)) {
    const facit = JSON.parse(fs.readFileSync(facitFile, 'utf8')) as { rooms: string[]; minM2?: Record<string, number>; totalM2: number; toleranceM2: number; objects: Record<string, number> };
    const areas = await page.evaluate(() => {
      const ppm = (window.__rfEditorDebug?.getScale() as { pixelsPerMm?: number } | undefined)?.pixelsPerMm ?? 1;
      return Object.fromEntries((window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'room').map((s) => {
        const p = (s.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
        let a = 0;
        for (let i = 0; i < p.length; i++) a += p[i].x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * p[i].y;
        return [(s as { name?: string }).name ?? '', Math.abs(a) / 2 / (ppm * ppm) / 1e6];
      }));
    });
    console.log('rummens golv m²:', JSON.stringify(areas));
    expect(Object.keys(areas).sort()).toEqual([...facit.rooms].sort());
    for (const [room, min] of Object.entries(facit.minM2 ?? {})) expect(areas[room], room).toBeGreaterThan(min);
    const total = Object.values(areas).reduce((a, b) => a + b, 0);
    expect(Math.abs(total - facit.totalM2), `golv ${total.toFixed(1)} m²`).toBeLessThanOrEqual(facit.toleranceM2);
    const objects = Object.fromEntries(Object.keys(facit.objects).map((k) => [k, Object.entries(landed).filter(([key]) => key.endsWith(`:${k}`)).reduce((n, [, c]) => n + c, 0)]));
    expect(objects).toEqual(facit.objects);
  }
});

test('länken i en plan som redan har rum: ritningen läggs inte in igen, bara fotona (Carl 11 dec)', async ({ page }) => {
  test.skip(!!DIR, 'the made-up listing only');
  await answerListing(page);
  await openDemoPlanner(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('listing-link-input').fill('maklare.example.se/bostad/storgatan-5');
  await page.getByTestId('listing-link-fetch').click();
  const sheet = page.getByTestId('add-sheet');
  await expect(sheet).toBeVisible({ timeout: 30_000 });
  // The drawing is shown, said to be left out, with the way to take it anyway; the button counts the photos only.
  await expect(sheet.getByTestId('add-sheet-heap-drawing')).toContainText('Planen har redan sina rum');
  await expect(sheet.getByTestId('add-sheet-commit')).toHaveText('Lägg in 2');
  await sheet.getByTestId('add-sheet-drawing-anyway').click();
  await expect(sheet.getByTestId('add-sheet-commit')).toHaveText('Lägg in 3');
});
