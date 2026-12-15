import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

/**
 * Hemägarens "väntar på dig" (beslut 27 okt § 5, docs/beslut-fable-2026-10-27.md).
 *
 * The example project seen as Hemägare: Väntar på dig shows the answer she owes (the waiting ÄTA "Flytta eluttag i köket",
 * 3 840 kr ex moms = 4 800 kr inkl. moms) before the invoice (the builder's "Delfaktura 1 – 50%", 67 000 + moms
 * − ROT = 73 190 kr). The ÄTA opens on the task's Ekonomi, where the price reads inkl. moms (§ 13). Seen as
 * the firm, the customer's rows do not exist and the budget tile says what its numbers are.
 *
 * Needs migration 20261028010000_demo_waiting_ata_and_vat.sql on the database. The public demo writes nothing,
 * so "godkänn ⇒ raden försvinner" is not tested here: answering happens on /ata/:token, which the demo has none of.
 */

const amount = (n: string) => new RegExp(n.replace(' ', '\\s?'));

async function openDemoOverview(page: Page, role: 'homeowner' | 'contractor') {
  await page.addInitScript((r) => {
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('demo_view_role', r);
  }, role);
  await page.goto('/demo?tab=overview');
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
}

test('hemägaren: det hon ska svara på före fakturan, med beloppen inkl. moms', async ({ page }) => {
  await openDemoOverview(page, 'homeowner');

  const waiting = page.getByTestId('waiting-on-you');
  await expect(waiting).toBeVisible({ timeout: 40_000 });
  const approval = waiting.getByTestId('waiting-ata');
  const invoice = waiting.getByTestId('waiting-invoice');
  await expect(approval).toContainText('Flytta eluttag i köket');
  await expect(approval).toContainText(amount('4 800'));
  await expect(approval).toContainText('inkl. moms');
  await expect(invoice).toContainText('Delfaktura 1');
  await expect(invoice).toContainText(amount('73 190'));
  await expect(invoice).toContainText('inkl. moms, efter ROT');
  // The builder's invoice has no "Betald": the firm settles it.
  await expect(invoice.getByRole('button', { name: 'Betald' })).toHaveCount(0);

  // Rank for the homeowner: the answer she owes, then the money (CLAUDE.md Modulregler).
  expect((await approval.boundingBox())!.y).toBeLessThan((await invoice.boundingBox())!.y);
  // One green button on the page: the first thing that waits.
  await expect(page.locator('main button.bg-primary, [data-testid="waiting-on-you"] button.bg-primary')).toHaveCount(1);

  // The ÄTA opens on the customer's own sheet: the price and the answer, never the firm's edit fields.
  await approval.getByRole('button', { name: 'Läs och svara' }).click();
  const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('client-approval') });
  await expect(sheet.getByTestId('client-approval')).toContainText(amount('4 800'), { timeout: 15000 });
  await expect(sheet.getByTestId('ata-awaiting-customer')).toContainText('Väntar på ditt godkännande');
  await expect(sheet.getByRole('button', { name: 'Uppdatera arbete' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The invoice says the same sum as the row.
  await invoice.getByRole('button', { name: 'Öppna' }).click();
  await expect(page).toHaveURL(/\/invoices\//);
  await expect(page.getByText(amount('73 190')).first()).toBeVisible({ timeout: 20_000 });
});

test('firman: ingen rad för kunden, och budgetbrickan säger fakturerat av avtalat, ex moms', async ({ page }) => {
  await openDemoOverview(page, 'contractor');
  await expect(page.getByTestId('pulse-budget-builder')).toContainText('fakturerat av avtalat, ex moms', { timeout: 15000 });
  await expect(page.getByTestId('waiting-ata')).toHaveCount(0);
});
