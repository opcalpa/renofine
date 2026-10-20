import { test, expect } from '@playwright/test';
import { login, requireAuth } from './helpers/auth';

// Hitta proffs reads professional_cards(), not profiles: since 2026-10-20 a
// profile row is visible only to people you work with, and the directory
// must not go quiet when that rule narrows. Read-only.
test('Hitta proffs lists professionals and opens a card', async ({ page }) => {
  requireAuth();
  await login(page);
  const cards = page.waitForResponse((r) => r.url().includes('/rpc/professional_cards'));
  await page.goto('/find-pros');
  const res = await cards;
  expect(res.status()).toBe(200);
  const rows = (await res.json()) as { id: string; company_name: string | null; name: string }[];
  expect(rows.length).toBeGreaterThan(0);
  expect(Object.keys(rows[0])).not.toContain('email');

  const first = rows[0].company_name || rows[0].name;
  await page.getByText(first, { exact: true }).first().click();
  await expect(page.getByRole('dialog').getByText(first).first()).toBeVisible();
});
