/**
 * layer-hierarchy-and-object-lineage-2026-10-22: Lager is the home's tree, docked left while the
 * details stand right. A spot marked in the kitchen folds the tree out to Kök › El › Spot and its
 * panel says "Hör till Kök › Taket"; both docks are open at 1400 px with the plan between them;
 * "Dölj golvet" names the zones it takes along and is one Ångra; what a drawing gave a room comes
 * off with one click and back with Ångra.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test.use({ viewport: { width: 1400, height: 900 } });

/** A spot in the middle of the kitchen and two zones in its floor; the kitchen's outlets tagged as from a drawing. */
async function furnishKitchen(page: Page) {
  return page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    type S = { id: string; type: string; name?: string; coordinates: { points: { x: number; y: number }[] }; metadata?: Record<string, unknown> };
    const shapes = d.getShapes() as unknown as S[];
    const kok = shapes.find((s) => s.type === 'room' && s.name === 'Kök')!;
    const xs = kok.coordinates.points.map((p) => p.x);
    const ys = kok.coordinates.points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const spot = d.execute('object.place', { definitionId: 'spotlight', center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } }) as { id: string };
    const rect = (a: number, b: number, c: number, e: number) => [{ x: a, y: b }, { x: c, y: b }, { x: c, y: e }, { x: a, y: e }];
    d.execute('shape.update', {
      id: kok.id,
      updates: {
        floorZones: [
          { id: 'zA', label: 'Nytt golv', material: 'Ek', points: rect(x0, y0, (x0 + x1) / 2, y1) },
          { id: 'zB', label: 'Klinker', material: 'Klinker', points: rect((x0 + x1) / 2, y0, x1, (y0 + y1) / 2) },
        ],
      },
    });
    // The outlets as if a drawing had laid them in: "Flooring.pdf".
    const importId = 'electrical-import-1761100000000';
    const outlets = (d.getShapes() as unknown as S[]).filter((s) => s.metadata?.unifiedObjectId === 'double_outlet');
    d.execute('shapes.update', {
      label: 'test',
      changes: outlets.map((o) => ({ id: o.id, updates: { metadata: { ...o.metadata, importId, importName: 'Flooring.pdf' } } })),
    });
    return { spot: spot.id, kok: kok.id, outlets: outlets.map((o) => o.id) };
  });
}

test('Lager som hemmets träd: spotten spåras till Kök › Taket, golvet döljs med sina zoner, bladets bidrag tas bort', async ({ page }) => {
  await openDemoPlanner(page);
  const { spot, kok, outlets } = await furnishKitchen(page);
  const shapes = () => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as { id: string; hidden?: boolean; metadata?: Record<string, unknown> }[]);

  // "Lager" in the top bar opens the tree on the left; with nothing marked, everything is folded.
  await page.evaluate(() => window.__rfEditorDebug!.select!([]));
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();
  const tree = page.getByTestId('layers-panel');
  await expect(tree).toBeVisible();
  await expect(tree.locator('[data-testid="tree-row-room"]', { hasText: 'Kök' })).toBeVisible();
  await expect(tree.locator(`[data-shape-id="${spot}"]`)).toHaveCount(0);

  // The spot marked on the plan: the tree folds out Kök › El › Spot and marks it.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), spot);
  const spotRow = tree.locator(`[role="treeitem"][data-shape-id="${spot}"]`);
  await expect(spotRow).toBeVisible();
  await expect(spotRow).toHaveAttribute('aria-selected', 'true');
  await expect(spotRow).toHaveAttribute('data-key', `r:${kok}/electrical/s:${spot}`);
  await expect(tree.locator(`[data-key="r:${kok}/electrical"]`)).toHaveAttribute('aria-expanded', 'true');

  // A click on the row opens its details on the right; the tree stays; "Hör till Kök › Taket".
  await spotRow.getByTestId('tree-row-label').click();
  const details = page.getByTestId('object-details-panel');
  await expect(details).toBeVisible();
  await expect(tree).toBeVisible();
  await expect(details.getByTestId('belongs-to')).toContainText('Hör till');
  await expect(details.getByTestId('belongs-to-crumb')).toHaveText(['Kök', 'Taket']);

  // Both docks at once with the plan between them, and the spot in that free part.
  const tb = (await tree.boundingBox())!;
  const db = (await page.getByTestId('details-panels').boundingBox())!;
  expect(db.x - (tb.x + tb.width)).toBeGreaterThan(500);
  const spotScreen = await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = (d.getShapes() as unknown as { id: string; metadata: { placementX: number; placementY: number } }[]).find((x) => x.id === id)!;
    const v = (d as unknown as { getView: () => { zoom: number; panX: number } }).getView();
    const c = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return c.left + s.metadata.placementX * v.zoom + v.panX;
  }, spot);
  expect(spotScreen).toBeGreaterThan(tb.x + tb.width);
  expect(spotScreen).toBeLessThan(db.x);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/D3-tree-and-details.png` });

  // A crumb shows where the spot sits: "Taket" opens Kök's ceiling row in the tree, the spot keeps its details.
  await details.getByTestId('belongs-to-crumb').nth(1).click();
  await expect(tree.locator(`[data-key="r:${kok}/ceiling"]`)).toBeVisible();
  await expect(details).toBeVisible();
  // Then the floor row: a click marks the kitchen and opens Golvdetaljer.
  await tree.locator(`[data-key="r:${kok}/floor"]`).getByTestId('tree-row-label').click();
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();

  // Dölj golvet: the menu says what goes ("golvet och 2 zoner i Kök"), one Ångra brings it back.
  const floorRow = tree.locator(`[data-key="r:${kok}/floor"]`);
  // Pointing at the eye says what it hides, before the click.
  await floorRow.hover();
  await floorRow.getByTestId('tree-row-eye').hover();
  await expect(tree.getByTestId('tree-hint')).toContainText('golvet och 2 zoner i Kök');
  await floorRow.getByTestId('tree-row-more').click();
  const hide = page.getByTestId('tree-menu-hide');
  await expect(hide).toHaveText('Dölj golvet och 2 zoner i Kök');
  await hide.click();
  await expect.poll(async () => (await shapes()).find((s) => s.id === kok)?.metadata?.floorHidden).toBe(true);
  await expect(floorRow.getByTestId('tree-row-eye')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Ångra' }).first().click();
  await expect.poll(async () => (await shapes()).find((s) => s.id === kok)?.metadata?.floorHidden ?? false).toBe(false);

  // The drawing's row at the foot: folds out to what it gave each room; Kök's part comes off, Ångra puts it back.
  const sheet = tree.getByTestId('imported-drawing').filter({ hasText: 'Flooring' });
  await sheet.scrollIntoViewIfNeeded();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Flooring', exact: true }).click();
  const kokPart = sheet.getByTestId('imported-drawing-rooms').locator('li', { hasText: 'Kök' });
  await expect(kokPart).toBeVisible();
  const inKitchen = await page.evaluate(({ outlets, kok }) => {
    const d = window.__rfEditorDebug!;
    const all = d.getShapes() as unknown as { id: string; type: string; coordinates: { points: { x: number; y: number }[] }; metadata: { placementX: number; placementY: number } }[];
    const room = all.find((s) => s.id === kok)!;
    const pts = room.coordinates.points;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return outlets.filter((id) => {
      const o = all.find((s) => s.id === id)!;
      return o.metadata.placementX > Math.min(...xs) - 40 && o.metadata.placementX < Math.max(...xs) + 40 && o.metadata.placementY > Math.min(...ys) - 40 && o.metadata.placementY < Math.max(...ys) + 40;
    });
  }, { outlets, kok });
  expect(inKitchen.length).toBeGreaterThan(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/D3-import-rooms.png` });
  await kokPart.hover();
  await kokPart.getByTestId('imported-drawing-room-remove').click();
  await expect.poll(async () => (await shapes()).filter((s) => inKitchen.includes(s.id)).length).toBe(0);
  // Only the kitchen's part: the other rooms' outlets from the same sheet stay.
  const others = outlets.filter((id) => !inKitchen.includes(id));
  expect((await shapes()).filter((s) => others.includes(s.id)).length).toBe(others.length);
  await page.getByRole('button', { name: 'Ångra' }).first().click();
  await expect.poll(async () => (await shapes()).filter((s) => inKitchen.includes(s.id)).length).toBe(inKitchen.length);
});
