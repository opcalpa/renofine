import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

/**
 * The DIY object grows up: a custom box gets width, depth, height, a floor
 * elevation and a colour from the selection row — each one undo step — and
 * "Rita eget objekt" turns six clicks into an L-shaped object whose outline
 * (footprint) 2D renders and 3D extrudes.
 */

interface ObjectFields {
  w?: number;
  d?: number;
  h?: number;
  bottom?: number;
  color?: string;
  footprint?: { x: number; y: number }[];
  unifiedObjectId?: string;
  name?: string;
}

const objectIds = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!
      .getShapes()
      .filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject)
      .map((s) => s.id)
  );

const fields = (page: Page, id: string) =>
  page.evaluate((shapeId) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === shapeId) as unknown as {
      name?: string;
      color?: string;
      metadata?: Record<string, unknown>;
    };
    if (!s) return null;
    const m = s.metadata ?? {};
    return {
      w: m.customWidthMM,
      d: m.customDepthMM,
      h: m.elevationHeight,
      bottom: m.elevationBottom,
      color: s.color,
      footprint: m.footprint,
      unifiedObjectId: m.unifiedObjectId,
      name: s.name,
    } as ObjectFields;
  }, id);

/** Undo once → `before`, redo once → `after`; reselect for the next edit. */
async function expectOneUndoStep(
  page: Page,
  id: string,
  pick: (f: ObjectFields) => unknown,
  before: unknown,
  after: unknown
) {
  expect(pick((await fields(page, id))!)).toEqual(after);
  await page.keyboard.press('ControlOrMeta+z');
  expect(pick((await fields(page, id))!)).toEqual(before);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(pick((await fields(page, id))!)).toEqual(after);
  await page.evaluate((shapeId) => window.__rfEditorDebug!.select([shapeId]), id);
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
}

async function setField(page: Page, testId: string, value: string) {
  const input = page.getByTestId(testId);
  await input.fill(value);
  await input.press('Enter');
}

test('custom object: B×D×H, floor elevation and colour from the selection row, one undo step each', async ({
  page,
}) => {
  await openDemoPlanner(page, { blank: true });

  await page.evaluate(() => {
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'custom_box');
    const mk = (type: string) =>
      new DragEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 500,
        clientY: rect.top + 400,
        dataTransfer: dt,
      });
    container.dispatchEvent(mk('dragover'));
    container.dispatchEvent(mk('drop'));
  });
  const [id] = await objectIds(page);
  expect(id).toBeTruthy();
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();

  // Defaults the fields show: the catalog board, 600 × 300 × 19, lying on the floor (Carl 8 dec).
  await expect(page.getByTestId('object-width')).toHaveValue('600');
  await openSelectionMore(page);
  await expect(page.getByTestId('object-height')).toHaveValue('19');
  await expect(page.getByTestId('object-elevation')).toHaveValue('0');

  await setField(page, 'object-width', '2400');
  await expectOneUndoStep(page, id, (f) => f.w, undefined, 2400);

  // B×D commit together, so the width step already stored the depth (300).
  await setField(page, 'object-depth', '900');
  await expectOneUndoStep(page, id, (f) => f.d, 300, 900);

  await openSelectionMore(page);
  await setField(page, 'object-height', '820');
  await expectOneUndoStep(page, id, (f) => f.h, 19, 820);

  await openSelectionMore(page);
  await setField(page, 'object-elevation', '150');
  await expectOneUndoStep(page, id, (f) => f.bottom, 0, 150);

  await openSelectionMore(page);
  await page.getByTestId('object-color').click();
  await page.getByTestId('object-color-terrakotta').click();
  await expectOneUndoStep(page, id, (f) => f.color, 'transparent', '#c4704f');

  // The row reflects the stored object; the swatch shows the colour.
  await expect(page.getByTestId('object-width')).toHaveValue('2400');
  await expect(page.getByTestId('object-depth')).toHaveValue('900');
  await openSelectionMore(page);
  await expect(page.getByTestId('object-height')).toHaveValue('820');
  await expect(page.getByTestId('object-elevation')).toHaveValue('150');
  await expect(page.getByTestId('object-color-chip')).toBeVisible();
});

test('Rita eget objekt: six clicks make an L-shaped object with a 6-point footprint', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  const mmPerPx = await page.evaluate(() => {
    const { pixelsPerMm } = (window.__rfEditorDebug as unknown as {
      getScale: () => { pixelsPerMm: number };
    }).getScale();
    return 1 / (pixelsPerMm || 0.1);
  });

  // Pick "Rita eget objekt" in the object panel (open its shelf if needed).
  await page.getByTestId('tool-objects').click();
  await expect(page.getByPlaceholder('Sök objekt...')).toBeVisible();
  const entry = page.locator('button[title="Skiva, rita formen"]');
  if ((await entry.count()) === 0) await page.getByRole('button', { name: /Platsbyggt/ }).click();
  await entry.click();
  await expect(page.getByPlaceholder('Sök objekt...')).toBeHidden();
  expect(await page.evaluate(() => (window.__rfEditorDebug as unknown as { getTool: () => string }).getTool())).toBe(
    'object'
  );

  // An L: 240 × 200 px outer box with a 150 × 110 px bite out of one corner.
  const L = [
    [300, 200],
    [540, 200],
    [540, 290],
    [390, 290],
    [390, 400],
    [300, 400],
  ];
  const before = await objectIds(page);
  for (const [x, y] of L) await page.mouse.click(box.x + x, box.y + y);
  await page.keyboard.press('Enter');

  const after = await objectIds(page);
  const added = after.filter((id) => !before.includes(id));
  expect(added).toHaveLength(1);
  const f = (await fields(page, added[0]))!;
  expect(f.unifiedObjectId).toBe('custom_box');
  expect(f.name).toBe('Skiva');
  expect(f.h).toBe(18);
  expect(f.bottom).toBe(0);
  expect(f.footprint).toHaveLength(6);

  const area = Math.abs(
    f.footprint!.reduce((sum, p, i, pts) => {
      const q = pts[(i + 1) % pts.length];
      return sum + p.x * q.y - q.x * p.y;
    }, 0) / 2
  );
  const expected = (240 * 200 - 150 * 110) * mmPerPx * mmPerPx;
  expect(Math.abs(area - expected) / expected).toBeLessThan(0.01);
  expect(f.w).toBe(Math.round(240 * mmPerPx));
  expect(f.d).toBe(Math.round(200 * mmPerPx));

  // Back on the select tool with the new object selected, its fields showing.
  expect(await page.evaluate(() => (window.__rfEditorDebug as unknown as { getTool: () => string }).getTool())).toBe(
    'select'
  );
  await openSelectionMore(page);
  await expect(page.getByTestId('object-height')).toHaveValue('18');

  // The whole drawing is ONE undo step.
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objectIds(page)).toEqual(before);
});

test('Rita eget objekt: a dragged rectangle is a plain custom box (no footprint)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;

  await page.getByTestId('tool-objects').click();
  await expect(page.getByPlaceholder('Sök objekt...')).toBeVisible();
  const entry = page.locator('button[title="Skiva, rita formen"]');
  if ((await entry.count()) === 0) await page.getByRole('button', { name: /Platsbyggt/ }).click();
  await entry.click();
  await expect(page.getByPlaceholder('Sök objekt...')).toBeHidden();

  const before = await objectIds(page);
  await page.mouse.move(box.x + 300, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 260, { steps: 5 });
  await page.mouse.move(box.x + 500, box.y + 280, { steps: 5 });
  await page.mouse.up();

  const added = (await objectIds(page)).filter((id) => !before.includes(id));
  expect(added).toHaveLength(1);
  const f = (await fields(page, added[0]))!;
  expect(f.footprint).toBeUndefined();
  expect(f.w).toBeGreaterThan(0);
  expect(f.d).toBeGreaterThan(0);
});
