/**
 * floorplanner-ui-is-hardcoded-swedish: someone who uses Renofine in English opens
 * the example, places a cabinet, and looks at the plan, the wall view and 3D — and
 * reads no Swedish. Swedish here means å/ä/ö in visible text, in a field, a tooltip,
 * an aria-label or a placeholder, or in the canvas's own text.
 *
 * Known exceptions are the demo's own content, not the interface: its room names
 * (Kök, Badrum …) and its project name are what the owner typed.
 */
import { test, expect, Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 180_000 });

const SHOTS = process.env.RF_SHOTS;

/** Every Swedish-looking string on screen that is not one of the demo's own names. */
async function swedishOnScreen(page: Page, allowed: string[]): Promise<string[]> {
  return page.evaluate((allowed) => {
    const SV = /[åäöÅÄÖ]/;
    const ok = (s: string) => {
      let rest = s;
      for (const a of allowed) rest = rest.split(a).join('');
      return !SV.test(rest);
    };
    const found = new Set<string>();
    const visible = (el: Element) => {
      const h = el as HTMLElement;
      if (typeof h.checkVisibility === 'function' && !h.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      const r = h.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      if (text && !ok(text) && n.parentElement && visible(n.parentElement)) found.add(text);
    }
    // What a field holds is on screen too (an object's name in its details).
    for (const el of document.querySelectorAll('input[type="text"], input:not([type]), textarea')) {
      const v = (el as HTMLInputElement).value;
      if (v && visible(el) && !ok(v)) found.add(`value=${v}`);
    }
    for (const el of document.querySelectorAll('[title],[aria-label],[placeholder]')) {
      if (!visible(el)) continue;
      for (const attr of ['title', 'aria-label', 'placeholder']) {
        const v = el.getAttribute(attr);
        if (v && !ok(v)) found.add(`${attr}=${v}`);
      }
    }
    // The canvas draws its own words (labels, measures): Konva's text nodes.
    type KNode = { className: string; isVisible: () => boolean; text?: () => string };
    const stages = (window as unknown as { Konva?: { stages: { find: (f: (n: KNode) => boolean) => KNode[] }[] } }).Konva?.stages ?? [];
    for (const s of stages) {
      for (const t of s.find((n) => n.className === 'Text')) {
        const v = t.text?.() ?? '';
        if (v && t.isVisible() && !ok(v)) found.add(`canvas: ${v}`);
      }
    }
    return [...found];
  }, allowed);
}

/** The demo's own content: its room names (the project's name has no å/ä/ö). */
async function demoNames(page: Page): Promise<string[]> {
  const rooms = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { type: string; name?: string }[])
      .filter((s) => s.type === 'room' && s.name)
      .map((s) => s.name!),
  );
  return rooms.sort((a, b) => b.length - a.length);
}

test('in English the planner, the wall view and 3D show no Swedish', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/demo?tab=spaceplanner&subtab=floorplan');
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0, undefined, { timeout: 20000 });
  await page.waitForTimeout(800);
  const allowed = await demoNames(page);
  const report: Record<string, string[]> = {};
  // What was found so far, if a step fails before the end.
  page.on('close', () => process.env.RF_TRACE && console.log(JSON.stringify(report, null, 1)));

  report.plan = await swedishOnScreen(page, allowed);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-1-engelska-plan-efter.png` });

  // The Show menu and the view settings, each open in turn.
  await page.getByTestId('sheet-picker').click();
  await page.waitForTimeout(300);
  report.showMenu = await swedishOnScreen(page, allowed);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sheet-picker')).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('view-settings-trigger').click({ force: true });
  await page.waitForTimeout(300);
  report.viewSettings = await swedishOnScreen(page, allowed);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('view-settings-trigger')).toHaveAttribute('aria-expanded', 'false');

  // Golvdetaljer for the kitchen.
  const kitchenId = await page.evaluate(
    () => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; type: string; name?: string }[]).find((s) => s.type === 'room' && /kök/i.test(s.name ?? ''))!.id,
  );
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), kitchenId);
  await page.getByTestId('open-room-details').click();
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  report.floorPanel = await swedishOnScreen(page, allowed);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select!([]));

  // The palette, and a base cabinet placed in the kitchen from it.
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Search/i).fill('Base cabinet');
  const item = page.getByTitle(/^Base cabinet$/i).first();
  await expect(item).toBeVisible();
  report.palette = await swedishOnScreen(page, allowed);
  const kitchen = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const room = (d.getShapes() as unknown as { type: string; name?: string; coordinates: { points: { x: number; y: number }[] } }[]).find(
      (s) => s.type === 'room' && /kök/i.test(s.name ?? ''),
    )!;
    const p = room.coordinates.points;
    const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    return { x: r.left + c.x * v.zoom + v.panX, y: r.top + c.y * v.zoom + v.panY };
  });
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
  await page.evaluate((at) => {
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    for (const type of ['dragover', 'drop']) {
      container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y }));
    }
  }, kitchen);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before + 1);
  const cabinet = await page.evaluate(() => {
    const s = window.__rfEditorDebug!.getShapes();
    return s[s.length - 1].id;
  });
  // Back to the select tool: the palette closes.
  await page.keyboard.press('Escape');
  await expect(page.getByPlaceholder(/Search/i)).toBeHidden();
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), cabinet);
  await page.waitForTimeout(300);
  report.selected = await swedishOnScreen(page, allowed);
  await page.getByTestId('open-object-details').click();
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.waitForTimeout(300);
  report.details = await swedishOnScreen(page, allowed);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-2-engelska-objekt-efter.png` });
  await page.keyboard.press('Escape');

  // Its right-click menu.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), cabinet);
  await page.mouse.click(kitchen.x, kitchen.y, { button: 'right' });
  await expect(page.getByTestId('editor-context-menu')).toBeVisible();
  report.contextMenu = await swedishOnScreen(page, allowed);
  await page.keyboard.press('Escape');

  // The wall view, on the wall the cabinet stands at.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), cabinet);
  await page.getByTestId('view-wall').click();
  await page.waitForTimeout(1500);
  report.wall = await swedishOnScreen(page, allowed);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-3-engelska-vagg-efter.png` });

  // 3D, from the wall view's own switch.
  await page.getByTestId('elevation-view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await page.waitForTimeout(1500);
  report['3d'] = await swedishOnScreen(page, allowed);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-4-engelska-3d-efter.png` });

  if (process.env.RF_TRACE) console.log(JSON.stringify(report, null, 1));
  const found = Object.entries(report).filter(([, v]) => v.length > 0);
  expect(found, JSON.stringify(Object.fromEntries(found), null, 1)).toEqual([]);
});
