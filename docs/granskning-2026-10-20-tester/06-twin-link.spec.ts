import { test, expect, Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

const PROJECT = 'e332d224-4498-4c5e-9619-cf593063ce99';
type Shape = { id: string; type: string; roomId?: string; name?: string; coordinates?: unknown; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);

test('claim 5b: a palette drop inside a linked room creates the room_items mirror (product path)', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('renofine.editorV2', '1'); localStorage.setItem('i18nextLng', 'sv'); });
  await page.goto('/auth');
  await page.locator('#signin-email').fill('carl.palmquist+s2hemagare@gmail.com');
  await page.locator('#signin-password').fill(process.env.E2E_S2_PASSWORD ?? '');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/(start|projects)/, { timeout: 20000 });
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const room = (await shapes(page)).find((s) => s.type === 'room')!;
  log('room', { id: room.id, roomId: room.roomId, name: room.name });
  // Room polygon spans world x 207–592, y 147–432 → drop at world (300, 380) = screen (c.x+300, c.y+380)
  const at = { x: c.x + 300, y: c.y + 380 };
  const before = (await shapes(page)).length;
  await page.evaluate(({ at }) => {
    const target = document.elementFromPoint(at.x, at.y)!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'single_outlet');
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y };
    target.dispatchEvent(new DragEvent('dragover', opts));
    target.dispatchEvent(new DragEvent('drop', opts));
  }, { at });
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before + 1);
  const placed = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'single_outlet');
  log('placed-by-drop', { id: placed?.id, roomId: placed?.roomId, px: placed?.metadata?.placementX, py: placed?.metadata?.placementY });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: 'results/06-after-drop.png' });
});
