import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

/**
 * Hemägarens "väntar på dig" (beslut 27 okt § 5, docs/beslut-fable-2026-10-27.md).
 *
 * The example project seen as Hemägare: Översikt shows Att godkänna (the waiting ÄTA "Flytta eluttag i köket",
 * 3 840 kr ex moms = 4 800 kr inkl. moms) before Att betala (the builder's "Delfaktura 1 – 50%", 67 000 + moms
 * − ROT = 73 190 kr). The ÄTA opens on the task's Ekonomi, where the price reads inkl. moms (§ 13). Seen as
 * the firm, neither customer tile exists and the budget tile says what its numbers are.
 *
 * Needs migration 20261028010000_demo_waiting_ata_and_vat.sql on the database. The public demo writes nothing,
 * so "godkänn ⇒ brickan försvinner" is not tested here: answering happens on /ata/:token, which the demo has none of.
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

test('hemägaren: Att godkänna före Att betala, med beloppen inkl. moms', async ({ page }) => {
  await openDemoOverview(page, 'homeowner');

  const approvals = page.getByTestId('tile-approvals');
  const payments = page.getByTestId('tile-upcoming-payments');
  await expect(approvals).toBeVisible({ timeout: 15000 });
  await expect(approvals).toContainText('Att godkänna');
  await expect(approvals).toContainText('1 väntar på ditt svar');
  await expect(approvals).toContainText(amount('4 800'));
  await expect(payments).toBeVisible();
  await expect(payments).toContainText('Att betala');
  await expect(payments).toContainText(amount('73 190'));

  // Rank for the homeowner: Att godkänna, then Att betala (CLAUDE.md Modulregler).
  const a = (await approvals.boundingBox())!;
  const p = (await payments.boundingBox())!;
  expect(a.y < p.y || (a.y === p.y && a.x < p.x)).toBe(true);

  // The invoice list: the builder's part invoice, what is left to pay, and no "Betald" — the firm settles it.
  await payments.click();
  const invoicePanel = page.getByTestId('panel-upcoming-payments');
  await expect(invoicePanel).toContainText('Delfaktura 1');
  await expect(invoicePanel).toContainText(amount('73 190'));
  await expect(invoicePanel).toContainText('inkl. moms, efter ROT');
  await expect(invoicePanel.getByRole('button', { name: 'Betald' })).toHaveCount(0);

  // The ÄTA opens where it is answered: the task's Ekonomi, priced inkl. moms.
  await approvals.click();
  const approvalPanel = page.getByTestId('panel-approvals');
  await expect(approvalPanel).toContainText('Flytta eluttag i köket');
  await expect(approvalPanel).toContainText(amount('4 800'));
  await approvalPanel.getByTestId('approval-ata').click();
  await expect(page.getByTestId('task-economy-total')).toContainText(amount('4 800'), { timeout: 15000 });
  await expect(page.getByTestId('task-economy-total')).toContainText('inkl. moms');
  await expect(page.getByTestId('ata-awaiting-customer')).toContainText('Väntar på ditt godkännande');
});

test('firman: inga kundbrickor, och budgetbrickan säger fakturerat av avtalat, ex moms', async ({ page }) => {
  await openDemoOverview(page, 'contractor');
  await expect(page.getByTestId('pulse-budget-builder')).toContainText('fakturerat av avtalat, ex moms', { timeout: 15000 });
  await expect(page.getByTestId('tile-approvals')).toHaveCount(0);
});
