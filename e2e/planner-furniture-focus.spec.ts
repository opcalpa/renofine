/**
 * Möbelläget (furniture-focus-mode-2026-11-23, steg 1–2): Carls nattduksbord
 * (400 × 300 × 550, topp ovanpå, hyllplan mellan sidorna, list baktill) bredvid
 * sängen öppnas för sig. Tre raka vyer, rummet grått, hyllplanet dras uppåt och
 * fäster, glappet står som siffra, och "Klar" lämnar möbeln där den står i rummet.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('nattduksbordet öppnas för sig, hyllplanet flyttas med mått och fäste', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    // mm → world at 0.1; centred on c, the back at y −150.
    const parts = [
      { x: 0, y: 0, w: 400, d: 300, h: 18, b: 532 },
      { x: -19.1, y: 0, w: 18, d: 300, h: 532, b: 0 },
      { x: 19.1, y: 0, w: 18, d: 300, h: 532, b: 0 },
      { x: 0, y: 0, w: 364, d: 300, h: 18, b: 169 },
      { x: 0, y: -14.1, w: 364, d: 18, h: 80, b: 452 },
    ];
    const out: string[] = [];
    for (const p of parts) {
      const s = d.execute('object.place', { definitionId: 'custom_box', center: { x: c.x + p.x, y: c.y + p.y } }) as { id: string; metadata?: Record<string, unknown> };
      d.execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, customWidthMM: p.w, customDepthMM: p.d, elevationHeight: p.h, elevationBottom: p.b, material: 'oak' } } });
      out.push(s.id);
    }
    d.execute('object.place', { definitionId: 'furniture_bed_double', center: { x: c.x - 105, y: c.y + 80 } });
    d.execute('selection.group', { ids: out, name: 'Nattduksbord' });
    d.select(out);
    return out;
  }, c);
  expect(ids).toHaveLength(5);

  const onTop = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + c.x * v.zoom + v.panX, y: r.top + (c.y + 5) * v.zoom + v.panY };
  }, c);
  // One click selects the group; its row offers the furniture on its own.
  await page.mouse.click(onTop.x, onTop.y);
  await page.getByTestId('selection-open-focus').click();

  const focus = page.getByTestId('furniture-focus');
  await expect(focus).toBeVisible();
  await expect(page.getByTestId('furniture-focus-title')).toHaveText('Nattduksbord');
  await expect(focus).toContainText('400 × 300 × 550 mm');
  await expect(page.getByTestId('furniture-parts').locator('li')).toHaveCount(5);
  await expect(page.getByTestId('furniture-parts')).toContainText('Hyllplan');
  await expect(page.getByTestId('furniture-parts')).toContainText('List baktill');
  await expect(page.getByTestId('furniture-parts')).toContainText('Topp');

  // The shelf, chosen from the list: 169 to the floor as a number.
  await page.getByTestId('furniture-parts').getByText('Hyllplan').click();
  await expect(page.getByTestId('furniture-from-floor')).toHaveValue('169');
  await expect(page.getByTestId('furniture-gap').first()).toBeVisible();
  if (process.env.RF_SHOTS) await focus.screenshot({ path: `${process.env.RF_SHOTS}/furniture-front.png` });

  // Dragged up ~100 mm in the front view, then typed: the shelf lands where it is told.
  const shelf = page.getByTestId(`furniture-board-${ids[3]}`);
  const box = (await shelf.boundingBox())!;
  const pxPerMm = box.width / 364;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 50 * pxPerMm, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 100 * pxPerMm, { steps: 4 });
  await page.mouse.up();
  const after = Number(await page.getByTestId('furniture-from-floor').inputValue());
  expect(after).toBeGreaterThan(240);
  expect(after).toBeLessThan(300);

  await page.getByTestId('furniture-from-floor').fill('200');
  await page.getByTestId('furniture-from-floor').press('Enter');
  await expect(page.getByTestId('furniture-from-floor')).toHaveValue('200');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByTestId('furniture-from-floor')).toHaveValue('201');

  // Side and top views draw the same boards; from the side the shelf is behind the near side.
  await page.getByTestId('furniture-view-side').click();
  await expect(shelf).toBeVisible();
  if (process.env.RF_SHOTS) await focus.screenshot({ path: `${process.env.RF_SHOTS}/furniture-side.png` });
  await page.getByTestId('furniture-view-top').click();
  if (process.env.RF_SHOTS) await focus.screenshot({ path: `${process.env.RF_SHOTS}/furniture-top.png` });

  // Done: back in the room, the shelf where it was put, in one undo step per move.
  await page.getByTestId('furniture-done').click();
  await expect(focus).toBeHidden();
  await expect(page.getByText('Nattduksbord står kvar i rummet med dina ändringar')).toBeVisible();
  const bottom = await page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { elevationBottom: number } };
    return s.metadata.elevationBottom;
  }, ids[3]);
  expect(bottom).toBe(201);
});
