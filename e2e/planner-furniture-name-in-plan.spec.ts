/**
 * An own furniture built from boards is labelled once in the plan, with its name, as 3D calls it (own-furniture-name-in-plan
 * 8 dec: the bed cabinet read "Skiva 800×600×19 mm" on every board in the plan, "Sängskåp" in 3D).
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });

/** Every text the plan's canvas draws. */
const planTexts = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { Konva: { stages: { find: (s: string) => { text: () => string }[] }[] } }).Konva.stages.flatMap((st) =>
      st.find('Text').map((t) => t.text()),
    ),
  );

test('a furniture of two boards reads its name once in the plan, not each board\'s size', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  for (const dx of [-30, 30]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  await page.keyboard.press('Escape');
  // Two loose boards: each says what it is and its size.
  await expect.poll(async () => (await planTexts(page)).filter((t) => /^Skiva\n.*mm$/.test(t)).length).toBe(2);

  await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const boards = (d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box').map((b) => b.id);
    d.execute('selection.group', { ids: boards, name: 'Sängskåp' });
  });
  // One furniture: its name once, no board's sort or size.
  await expect.poll(async () => (await planTexts(page)).filter((t) => t === 'Sängskåp').length).toBe(1);
  expect((await planTexts(page)).filter((t) => t.startsWith('Skiva'))).toEqual([]);
});
