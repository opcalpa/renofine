/**
 * A whole own furniture selected in 3D: its name over it is written over by a click (Carl 10 dec: "Egen möbel" →
 * Nattduksbord). Esc leaves it as it was.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

test('3D: hela den egna möbeln markerad, klick på namnet, skriv Nattduksbord', async ({ page }) => {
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
  const ids = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const boards = (d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box').map((b) => b.id);
    d.execute('selection.group', { ids: boards, name: 'Egen möbel' });
    d.select(boards);
    return boards;
  });
  expect(ids).toHaveLength(2);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  const name = page.getByTestId('3d-furniture-name-edit');
  await expect(name).toHaveText('Egen möbel', { timeout: 30000 });

  // Esc keeps the old name.
  await name.click();
  await page.getByTestId('3d-furniture-name-input').fill('Fel');
  await page.getByTestId('3d-furniture-name-input').press('Escape');
  await expect(name).toHaveText('Egen möbel');

  await name.click();
  await page.getByTestId('3d-furniture-name-input').fill('Nattduksbord');
  await page.getByTestId('3d-furniture-name-input').press('Enter');
  await expect(name).toHaveText('Nattduksbord');
});
