/**
 * Pengar har riktning (beslut 4 nov § 1). The firm's read-only budget says Kundpris · Kostnad · varav betalt, and
 * "varav betalt" is the same krona as Inköp's Betalt (before, Budget said "Spenderat 0 kr" beside "Betalt 4 403 kr").
 * The customer's read-only budget says Avtalat · Fakturerat · Betalat from her quotes and invoices, and never the
 * firm's cost. Test accounts only (E2E_FIRM_* = Marek, E2E_CLIENT_* = Anna in .env.local).
 */
import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const CLIENT = { email: process.env.E2E_CLIENT_EMAIL ?? '', password: process.env.E2E_CLIENT_PASSWORD ?? '' };
const PROJECT_ID = '3b199b61-9416-4bf2-8d19-2a1774e57d56'; // "Lind, Katarina Bangata 21: badrum + kök"

test.setTimeout(120_000);

test('the scene: Budget "varav betalt" is Inköp "Betalt", and no Spenderat', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/embed/stage');
  await page.getByRole('tab', { name: 'Inköp' }).click();
  const paidCell = page.getByRole('button', { name: /^BETALT/i });
  await expect(paidCell).toContainText('kr', { timeout: 20000 });
  const purchasesPaid = (await paidCell.innerText()).match(/[\d\s]+kr/)![0].replace(/\s/g, '');

  await page.getByRole('tab', { name: 'Budget' }).click();
  const budgetPaid = page.getByTestId('budget-firm-paid');
  await expect(budgetPaid).toContainText('varav betalt');
  await expect(budgetPaid).not.toContainText('…');
  expect((await budgetPaid.innerText()).replace(/\s/g, '')).toContain(purchasesPaid);
  await expect(page.getByTestId('budget-firm-summary')).toContainText('Kundpris');
  await expect(page.getByText('Spenderat')).toHaveCount(0);
});

test('the customer: Avtalat · Fakturerat · Betalat, never the firm\'s cost', async ({ page }) => {
  test.skip(!FIRM.email || !CLIENT.email, 'E2E_FIRM_* / E2E_CLIENT_* not set');
  const firmDb = createClient(process.env.VITE_SUPABASE_URL ?? '', process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '');
  const { error } = await firmDb.auth.signInWithPassword(FIRM);
  if (error) throw error;
  const { data: project } = await firmDb.from('projects').select('status').eq('id', PROJECT_ID).single();
  await firmDb.from('projects').update({ status: 'active' }).eq('id', PROJECT_ID);
  try {
    await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
    await login(page, CLIENT.email, CLIENT.password);
    await page.goto(`/projects/${PROJECT_ID}?tab=budget`);
    const summary = page.getByTestId('budget-customer-summary');
    await expect(summary).toBeVisible({ timeout: 20000 });
    await expect(summary).toContainText('Avtalat');
    await expect(summary).toContainText('Fakturerat');
    await expect(summary).toContainText('Kvar att betala');
    await expect(summary).toContainText('inkl. moms');
    await expect(page.getByTestId('budget-firm-summary')).toHaveCount(0);
    await expect(page.getByText('Kostnad', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Spenderat')).toHaveCount(0);
  } finally {
    await firmDb.from('projects').update({ status: project!.status }).eq('id', PROJECT_ID);
  }
});
