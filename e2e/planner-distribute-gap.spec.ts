/**
 * "Fördela jämnt" with a typed gap (Carl 11 dec: "markera alla och fördela jämnt men kan styra sedan vad det
 * gemensamma avståndet är"). The first selected stays; the rest line up from it with the typed gap between each.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const xs = (page: Page, ids: string[]) =>
  page.evaluate((ids) => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata: { placementX: number } }[];
    return ids.map((id) => shapes.find((s) => s.id === id)!.metadata.placementX);
  }, ids);

async function typeGap(page: Page, at: { x: number; y: number }, mm: string) {
  await page.mouse.click(at.x, at.y, { button: 'right' });
  const menu = page.getByTestId('editor-context-menu');
  await menu.getByTestId('context-fold-build').click();
  const gap = menu.getByTestId('arrange-distribute-gap');
  await expect(gap).toBeVisible();
  await gap.scrollIntoViewIfNeeded();
  await menu.screenshot({ path: 'test-results/distribute-gap-menu.png' });
  await gap.fill(mm);
  await gap.press('Enter');
  await expect(menu).toBeHidden();
}

test('Fördela jämnt: ett skrivet mellanrum ställer resten efter den första', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { ids, ppm } = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const ppm = (d.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const ids = [300, 450, 700].map((x) => {
      const id = (d.placeObject('base_cabinet', { x, y: 300 }) as unknown as { id: string }).id;
      const s = (d.getShapes() as unknown as { id: string; metadata: Record<string, unknown> }[]).find((v) => v.id === id)!;
      d.execute('shape.update', { id, updates: { rotation: 0, wallRelative: undefined, metadata: { ...s.metadata, placementX: x, placementY: 300, rotation: 0 } } });
      return id;
    });
    return { ids, ppm };
  });
  // The middle one first: it is the one that stays.
  const order = [ids[1], ids[0], ids[2]];
  await page.evaluate((ids) => window.__rfEditorDebug!.select!(ids), order);
  const at = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + 450 * v.zoom + v.panX, y: r.top + 300 * v.zoom + v.panY };
  });
  const before = await xs(page, ids);

  await typeGap(page, at, '300');
  const a = await xs(page, ids);
  expect(a[1], 'den först markerade står still').toBeCloseTo(before[1], 3);
  expect(a[1] - a[0], 'samma mellanrum på båda sidor').toBeCloseTo(a[2] - a[1], 3);
  await expect(page.getByText(/2 mellanrum på 300 mm|2 gaps of 300 mm/)).toBeVisible();

  await typeGap(page, at, '600');
  const b = await xs(page, ids);
  expect(b[1]).toBeCloseTo(before[1], 3);
  expect((b[2] - b[1]) - (a[2] - a[1]), '300 mm mer mellan varje').toBeCloseTo(300 * ppm, 3);
  expect((b[1] - b[0]) - (a[1] - a[0])).toBeCloseTo(300 * ppm, 3);

  // Ångra takes the second gap back, in one step.
  await page.keyboard.press('Meta+z');
  const c = await xs(page, ids);
  expect(c[2] - c[1]).toBeCloseTo(a[2] - a[1], 3);
});
