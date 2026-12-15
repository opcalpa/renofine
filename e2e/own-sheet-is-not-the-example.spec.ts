import { test, expect } from '@playwright/test';

/**
 * ux-rond 13 nov, kort ux13-eget-blad-ar-inte-exemplet: her own sheet lives on the example's
 * address, but it is hers. "Börja om" gave her the example flat, "Skapa ny plan" said
 * "Exemplet går inte att ändra", and Tillbaka led into the example project.
 */
test('eget blad: Börja om ger ett tomt blad, spärren säger Spara ritningen först, Tillbaka går till startsidan', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.clear();
    localStorage.setItem('i18nextLng', 'sv');
  });
  await page.goto('/');
  await page.getByTestId('landing-hero-cta').click();
  await page.waitForURL(/\/projects\//);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }, { x: c.x - 200, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  await page.getByRole('dialog').getByPlaceholder(/Vardagsrum/).fill('Ateljé');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBeGreaterThan(0);

  // The lock on her own sheet asks for a save, not an account for "the example".
  await page.getByTestId('planner-share-menu').click();
  await page.getByRole('menuitem', { name: /Dela uppgift/ }).click();
  await expect(page.getByText('Spara ritningen först')).toBeVisible();
  await expect(page.getByText('Exemplet går inte att ändra')).toHaveCount(0);
  await page.getByRole('button', { name: 'Spara min ritning' }).last().click();
  await expect(page.getByRole('heading', { name: 'Spara din ritning' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Back after a reload, "Börja om" empties her sheet instead of laying out the example flat.
  await page.reload();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.getByRole('button', { name: 'Börja om' }).click();
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(0);
  await page.reload();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(0);
  await expect(page.getByText('Min ritning', { exact: true }).first()).toBeVisible();

  // Tillbaka leaves her sheet for the start page, not for the example project.
  await page.getByRole('button', { name: 'Tillbaka' }).first().click();
  await expect(page).toHaveURL((u) => !u.pathname.startsWith('/projects/'));
});
