/**
 * En dörr in (import-one-door-ask-and-suggest fas 1): "Ladda upp en ritning"
 * says what the file is. A plan becomes walls and rooms; a wall elevation
 * picked on the PLAN finds the wall it fits and opens it with the sheet
 * already read; a picture inside a PDF lies down as a layer with its next
 * steps offered.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, countShapes } from './lib/demoPlanner';

interface Shape {
  type: string;
  metadata?: { unifiedObjectId?: string; source?: string };
}

const SHOTS = process.env.RF_SHOTS;

test('en ritning in: planen först, sedan väggvyn från planen landar på rätt vägg', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });

  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader).toContainText('Planritning', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('Det här är en planritning i 1:50 med 4 rum');
  await page.getByTestId('vector-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 15000 });

  // The same button, a wall elevation this time.
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  // One view on the sheet: the import's dock asks which wall, beside the plan (import-review-dock).
  const view = page.getByTestId('elevation-sheet-view');
  await expect(view).toHaveCount(1, { timeout: 30000 });
  await expect(view).toContainText('3 500 mm bred');
  await expect(page.getByTestId('elevation-sheet-title')).toContainText('Passar väggen åt norr i SOVRUM');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-elevation.png` });

  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('elevation-sheet-open').click();
  // The wall opens with the sheet already read: no second file question.
  const dialog = page.getByTestId('elevation-import-dialog');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await expect(dialog).toContainText('4 överskåp');
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();
  const cabinets = () =>
    page.evaluate(() =>
      ((window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as Shape[]).filter((s) => s.metadata?.source === 'vector-pdf-elevation').length
    );
  expect(await cabinets()).toBe(8);

  // Koppla före skapa: the same wall view again updates the eight, it does not add eight more.
  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();
  expect(await cabinets()).toBe(8);

  // Back on the plan: Lager lists the imports, and one takes out only what it added.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-elevation-objects]')).toBeHidden({ timeout: 10000 });
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();
  const listed = page.getByTestId('imported-drawing');
  await expect(listed).toHaveCount(2);
  await expect(listed.first()).toContainText('vaggvy-kok');
  await expect(listed.nth(1)).toContainText('vektorplan-tre-rum');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-imports.png` });
  const walls = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length);
  await listed.first().getByTestId('imported-drawing-remove').click();
  await expect.poll(cabinets).toBe(0);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length)).toBe(walls);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(cabinets).toBe(8);
});

test('en bild i en PDF blir underlag och nästa steg erbjuds på bilden', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  // A guest cannot store files; here storage says yes and keeps the file, so the flow itself is
  // what is tested, including the step that reads the stored layer back.
  let stored: Buffer | null = null;
  await page.route('**/storage/v1/object/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST' && req.url().includes('/object/sign/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"signedURL":"/object/sign/project-files/x.png?token=e2e"}' });
    }
    if (req.method() === 'POST' && !req.url().includes('/object/list/')) {
      stored = filePart(req.postDataBuffer(), req.headers()['content-type'] ?? '');
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"Key":"project-files/x.png"}' });
    }
    if (req.method() === 'GET' && stored && req.url().includes('/object/sign/project-files/x.png')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: stored });
    }
    return route.continue();
  });
  const before = await countShapes(page, 'image');
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/tvasidig-ritning.pdf');
  await page.getByTestId('underlay-page-1').click();
  await expect(page.getByTestId('layer-next-steps')).toBeVisible({ timeout: 30000 });
  await expect.poll(async () => countShapes(page, 'image'), { timeout: 15000 }).toBe(before + 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-picture.png` });
  // A picture with no room names Renofine can grow rooms from goes on to the AI tracer.
  await page.route('**/functions/v1/read-plan-names', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"names":[]}' }));
  await page.getByTestId('layer-step-trace').click();
  await expect(page.getByTestId('trace-layer-panel')).toBeVisible({ timeout: 20000 });
});

/** The file inside a multipart upload (storage-js sends a Blob as form data), or the body as it is. */
function filePart(body: Buffer | null, contentType: string): Buffer | null {
  const boundary = /boundary=(.+)$/.exec(contentType)?.[1];
  if (!body || !boundary) return body;
  for (const part of body.toString('latin1').split(`--${boundary}`)) {
    const head = part.indexOf('\r\n\r\n');
    if (head < 0 || !/content-type:\s*image\//i.test(part.slice(0, head))) continue;
    return Buffer.from(part.slice(head + 4, part.lastIndexOf('\r\n')), 'latin1');
  }
  return body;
}

/** Drop files on the canvas the way the desktop does: a DataTransfer with File objects. */
async function dropOnCanvas(page: import('@playwright/test').Page, files: { path: string; name: string; type: string }[]) {
  const fs = await import('node:fs');
  const payload = files.map((f) => ({ name: f.name, type: f.type, b64: fs.readFileSync(f.path).toString('base64') }));
  const transfer = await page.evaluateHandle((items) => {
    const dt = new DataTransfer();
    for (const it of items) {
      const bytes = Uint8Array.from(atob(it.b64), (c) => c.charCodeAt(0));
      dt.items.add(new File([bytes], it.name, { type: it.type }));
    }
    return dt;
  }, payload);
  const canvas = page.getByTestId('editor-v2-canvas');
  await canvas.dispatchEvent('dragenter', { dataTransfer: transfer });
  await canvas.dispatchEvent('dragover', { dataTransfer: transfer });
  await expect(page.getByTestId('canvas-file-drop')).toBeVisible();
  await canvas.dispatchEvent('drop', { dataTransfer: transfer });
}

test('en ritning släppt på ritytan tar samma väg som knappen, och annat än ritningar sägs ifrån', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  await dropOnCanvas(page, [
    { path: 'e2e/fixtures/vektorplan-tre-rum.pdf', name: 'vektorplan-tre-rum.pdf', type: 'application/pdf' },
    { path: 'package.json', name: 'anteckningar.txt', type: 'text/plain' },
  ]);
  await expect(page.getByText('1 filer är inte ritningar eller bilder')).toBeVisible({ timeout: 10000 });
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader).toContainText('Planritning', { timeout: 30000 });
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('4 rum');
  await expect(page.getByTestId('canvas-file-drop')).toBeHidden();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-canvas-drop.png` });
  await page.getByTestId('vector-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 15000 });
  expect(await countShapes(page, 'room')).toBeGreaterThan(0);
});

test('en arkitektplan utan dörrsymboler: förslaget med rummen (förrådet "EV. FRD" med) är den enda gröna knappen, och den lägger in rummen', async ({ page }) => {
  // Carl 16 okt: the suggestion was there, but "kan inte läsa" and a green "Lägg den som underlag"
  // led him to the old AI dialog. The first click a stranger makes is what is tested here.
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  await dropOnCanvas(page, [{ path: 'e2e/fixtures/arkitektplan-utan-dorrar.pdf', name: 'arkitektplan-utan-dorrar.pdf', type: 'application/pdf' }]);
  const reader = page.getByTestId('vector-import-dialog');
  await expect(page.getByTestId('picture-suggestion')).toContainText('8 rum', { timeout: 30000 });
  await expect(reader.getByTestId('drawing-kind-none')).toHaveCount(0);
  const primary = reader.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAttribute('data-testid', 'picture-import-confirm');
  await expect(reader.getByTestId('drawing-as-layer')).toHaveText('Bara som underlag, jag ritar själv');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-picture-rooms.png` });
  const rooms = await countShapes(page, 'room');
  await primary.click();
  await expect(reader).toBeHidden({ timeout: 15000 });
  await expect.poll(() => countShapes(page, 'room')).toBe(rooms + 8);
});

test('en säljplan där linjerna bara ger 20 av 50 m² läses som bild, och förslaget är den enda gröna knappen', async ({ page }) => {
  // Blind review 16 okt: Peab 02 went through the line reader at 1:75 (2 rooms, 20 of the 50 m² on the sheet)
  // and gave black wall lumps; the picture reading gives 4 rooms. The written area is the yardstick.
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  await dropOnCanvas(page, [{ path: 'e2e/fixtures/saljplan-peab-50-kvm.pdf', name: 'Lägenhet 2 rok 50 kvm.pdf', type: 'application/pdf' }]);
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader.getByTestId('drawing-handover')).toContainText('av 50 m²', { timeout: 45000 });
  await expect(reader.getByTestId('vector-import-suggestion')).toHaveCount(0);
  await expect(reader.getByTestId('drawing-kind-none')).toHaveCount(0);
  const primary = reader.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAttribute('data-testid', 'picture-import-confirm');
  // Not sure of itself (39 of 50 m²): the rooms land now, the walls wait on the plan.
  await expect(primary).toContainText('väggarna får du se först');
  const found = Number((await primary.innerText()).match(/(\d+) rum/)?.[1]);
  expect(found).toBeGreaterThanOrEqual(3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-handover.png` });
  const rooms = await countShapes(page, 'room');
  const walls = await countShapes(page, 'wall');
  await primary.click();
  await expect(reader).toBeHidden({ timeout: 15000 });
  await expect.poll(() => countShapes(page, 'room')).toBe(rooms + found);
  expect(await countShapes(page, 'wall')).toBe(walls);

  const panel = page.getByTestId('import-stages-panel');
  // The rooms first, as their own question (Fable 18 okt punkt 5); yes shows the walls at once.
  await expect(panel.getByTestId('import-stage-rooms')).toContainText('Stämmer rummen?');
  await expect(panel.locator('button.bg-primary')).toHaveCount(1);
  await expect(panel.locator('button.bg-primary')).toHaveAttribute('data-testid', 'import-stage-rooms-keep');
  await expect(panel.getByTestId('import-stage-rooms-keep')).toHaveText('Ja, lägg in väggarna');
  await panel.locator('button.bg-primary').click();
  // One click: the walls are in and the next stage is asked (avskalningen 31 okt), Ångra in the toast.
  await expect.poll(() => countShapes(page, 'wall')).toBeGreaterThan(walls);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-stage-walls.png` });
  // Taking the walls back leaves the rooms.
  await page.locator('[data-sonner-toast]').filter({ hasText: 'inlagda' }).getByRole('button', { name: 'Ångra steget' }).click();
  await expect.poll(() => countShapes(page, 'wall')).toBe(walls);
  expect(await countShapes(page, 'room')).toBe(rooms + found);
  // The furnishings drawn in the PDF's lines come as their own stage (wardrobes, a basin, appliances), even
  // though the rooms were read from the picture; only what is recognised, nothing as unknown boxes.
  await expect(panel.getByTestId('import-stage-details')).toBeVisible();
  // Blind review 19 okt: the stage says which pieces, not only how many.
  await expect(panel.getByTestId('import-stage-objects')).not.toBeEmpty();
  const objects = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.metadata?.isUnifiedObject && s.metadata?.source === 'vector-pdf').map((s) => s.metadata?.fixtureKind as string));
  await panel.locator('button.bg-primary').click();
  await expect.poll(async () => (await objects()).length).toBeGreaterThanOrEqual(3);
  expect(await objects()).not.toContain('object');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-stage-details.png` });
  // One click per stage: the details in, the import is done.
  await expect(panel.getByTestId('import-stages-done')).toBeVisible();
});

test('en bild släppt av en gäst i demot blir underlag i webbläsaren, inte "Kunde inte ladda upp"', async ({ page }) => {
  // Blind review 16 okt: a guest may not store files, and every photo ended in a dead end.
  test.setTimeout(90000);
  await openDemoPlanner(page, { blank: true });
  const before = await countShapes(page, 'image');
  const transfer = await page.evaluateHandle(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 600;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 900, 600);
    g.lineWidth = 8;
    g.strokeRect(100, 100, 700, 400);
    const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.85));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'skiss-foto.jpg', { type: 'image/jpeg' }));
    return dt;
  });
  const target = page.getByTestId('editor-v2-canvas');
  await target.dispatchEvent('dragover', { dataTransfer: transfer });
  await target.dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByTestId('layer-next-steps')).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Kunde inte ladda upp')).toHaveCount(0);
  await expect(page.getByText('Bilden ligger bara i den här webbläsaren')).toBeVisible();
  await expect.poll(() => countShapes(page, 'image')).toBe(before + 1);
});

test('en PDF-plan importerad av en gäst i demot: ingen felruta, och ritningen ligger som underlag under rummen', async ({ page }) => {
  // demo-guest-underlay-not-saved: a guest may not store files, so the page stays in the browser like a dropped photo.
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  const images = await countShapes(page, 'image');
  const rooms = await countShapes(page, 'room');
  await dropOnCanvas(page, [{ path: 'e2e/fixtures/vektorplan-tre-rum.pdf', name: 'vektorplan-tre-rum.pdf', type: 'application/pdf' }]);
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader.getByTestId('vector-import-suggestion')).toContainText('4 rum', { timeout: 30000 });
  await reader.getByTestId('vector-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 20000 });
  await expect.poll(() => countShapes(page, 'room')).toBeGreaterThan(rooms);
  await expect.poll(() => countShapes(page, 'image')).toBe(images + 1);
  await expect(page.getByText('kunde inte sparas som lager')).toHaveCount(0);
  const kept = await page.evaluate(() =>
    (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'image').map((s) => String((s as { imageUrl?: string }).imageUrl ?? ''))
  );
  expect(kept.some((u) => u.startsWith('data:image/'))).toBe(true);
});

test('en ritning som inte passar planen läggs bredvid, och rummen som redan finns är orörda', async ({ page }) => {
  // Blind review 16 okt: laid on top, the demo's Kök shrank from 8.0 to 4.4 m² and rooms doubled.
  test.setTimeout(120000);
  await openDemoPlanner(page);
  const rooms = () =>
    page.evaluate(() =>
      window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').map((s) => ({ id: s.id, name: s.name, area: (s as { area?: number }).area }))
    );
  const drawn = await rooms();
  expect(drawn.length).toBeGreaterThan(0);
  await dropOnCanvas(page, [{ path: 'e2e/fixtures/arkitektplan-utan-dorrar.pdf', name: 'arkitektplan-utan-dorrar.pdf', type: 'application/pdf' }]);
  await page.getByTestId('picture-import-confirm').click({ timeout: 30000 });
  await expect(page.getByText('så den ligger bredvid')).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => (await rooms()).length).toBe(drawn.length + 8);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/one-door-beside.png` });
  const after = await rooms();
  for (const room of drawn) expect(after.find((r) => r.id === room.id)).toEqual(room);
  // The legend says each drawing's own floor, so the import's area can be checked against the sheet.
  // openDemoPlanner folds the legend away (4 nov); open it to read.
  await page.getByTestId('legend-dock-toggle').click();
  await expect(page.getByTestId('plan-areas-source-drawn')).toContainText('49,8 m²');
  await expect(page.locator('[data-testid^="plan-areas-source-"]')).toHaveCount(2);
  await expect(page.locator('[data-testid^="plan-areas-source-"]').nth(1)).toContainText('arkitektplan-utan-dorrar');
});

test('en köksvy på demoplanen föreslås i köket, inte i vardagsrummet, och Fel vägg visar andra väggar att välja', async ({ page }) => {
  // elevation-import-choose-wall (blind review 16 okt): two walls near 4 m, the file says kök.
  test.setTimeout(120000);
  await openDemoPlanner(page);
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  const reader = page.getByTestId('vector-import-dialog');
  const view = page.getByTestId('elevation-sheet-view');
  await expect(view).toHaveCount(1, { timeout: 30000 });
  const title = page.getByTestId('elevation-sheet-title');
  await expect(title).toContainText(/i Kök/);
  await expect(title).not.toContainText('Vardagsrum');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/elevation-kitchen-first.png` });
  await page.getByTestId('elevation-sheet-other-wall').click();
  const others = page.getByTestId('elevation-sheet-candidate');
  await expect(others.first()).toBeVisible();
  expect(await others.count()).toBeGreaterThanOrEqual(1);
  expect(await others.count()).toBeLessThanOrEqual(2);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/elevation-other-walls.png` });
});

test('samma säljplan en gång till som bild ersätter den första i stället för att lägga en kopia bredvid', async ({ page }) => {
  // Blind review 19 okt: the picture path had no duplicate check at all.
  test.setTimeout(150000);
  await openDemoPlanner(page, { blank: true });
  const file = [{ path: 'e2e/fixtures/saljplan-peab-50-kvm.pdf', name: 'Lägenhet 2 rok 50 kvm.pdf', type: 'application/pdf' }];
  const reader = page.getByTestId('vector-import-dialog');
  const placeOnce = async () => {
    await dropOnCanvas(page, file);
    await expect(page.getByTestId('picture-import-confirm')).toBeVisible({ timeout: 45000 });
  };
  await placeOnce();
  await expect(page.getByTestId('picture-import-replace')).toHaveCount(0);
  await page.getByTestId('picture-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 15000 });
  await page.getByTestId('import-stage-rooms-keep').click();
  await page.keyboard.press('Escape');
  const rooms = await countShapes(page, 'room');

  await placeOnce();
  await expect(page.getByTestId('picture-import-replace')).toHaveAttribute('data-state', 'checked');
  await page.getByTestId('picture-import-confirm').click();
  await expect(reader).toBeHidden({ timeout: 15000 });
  await page.getByTestId('import-stage-rooms-keep').click();
  await page.keyboard.press('Escape');
  await expect.poll(() => countShapes(page, 'room')).toBe(rooms);
});

test('Peab Borås 4 rok 118 kvm öppnas som planritning, inte som väggvyer', async ({ page }) => {
  // Seen live 20 okt: its stairs and wardrobe fronts read as two wall views, so the sheet opened as "Väggvyer" and a
  // homeowner with that plan got no further. The area written on it says sale plan (sheetKind.ts).
  test.setTimeout(120000);
  await page.route('**/functions/v1/read-plan-names', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: [] }) }));
  await openDemoPlanner(page, { blank: true });
  await dropOnCanvas(page, [{ path: 'e2e/fixtures/saljplan-peab-boras-118-kvm.pdf', name: 'Lägenhet 4 rok 118 kvm (Peab, Borås).pdf', type: 'application/pdf' }]);
  const reader = page.getByTestId('vector-import-dialog');
  await expect(reader.getByTestId('vector-import-suggestion').or(reader.getByTestId('drawing-handover'))).toBeVisible({ timeout: 45000 });
  await expect(page.getByTestId('elevation-sheet')).toHaveCount(0);
  await expect(reader.getByTestId('drawing-kind-question')).toHaveCount(0);
});
