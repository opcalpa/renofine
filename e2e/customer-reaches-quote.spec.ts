/**
 * Kunden når fram (nattprov 3 nov, jobb 1). Nothing the firm sent reached the customer: sharing a quote failed on a
 * missing column, an address typed with a capital letter could not be accepted, and the customer who got in landed
 * on the newest row, an ÄTA draft. This walks the whole way on the nattprov test project, with the address typed
 * the way a phone types it.
 *
 * Runs against prod data on test accounts only (E2E_FIRM_* = Marek, E2E_CLIENT_* = Anna in .env.local).
 * Each run sends one quote email to Anna's alias.
 */
import { test, expect, type Browser } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const CLIENT = { email: process.env.E2E_CLIENT_EMAIL ?? '', password: process.env.E2E_CLIENT_PASSWORD ?? '' };
const PROJECT_ID = '3b199b61-9416-4bf2-8d19-2a1774e57d56'; // "Lind, Katarina Bangata 21: badrum + kök"
const SENT_QUOTE_ID = '77ee183f-51f8-4381-9fd3-cf78b705742d'; // OFF-2026-001, sent
const ATA_DRAFT_ID = 'c5947d8d-4092-408d-a2cd-d603ad38ae3c'; // OFF-2026-002, ÄTA draft

test.skip(!FIRM.email || !CLIENT.email, 'E2E_FIRM_* / E2E_CLIENT_* not set');
test.setTimeout(120_000);

async function asFirm() {
  const sb = createClient(process.env.VITE_SUPABASE_URL ?? '', process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '');
  const { error } = await sb.auth.signInWithPassword(FIRM);
  if (error) throw error;
  return sb;
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  return page;
}

test('the firm shares a quote to an address with capitals, and the customer accepts and lands on it', async ({ browser }) => {
  const typed = CLIENT.email.replace(/^c/, 'C').replace(/nov3/, 'Nov3'); // "Carl.palmquist+clientNov3@…", as a phone types it
  const firmDb = await asFirm();
  await firmDb.from('project_invitations').delete().eq('related_quote_id', SENT_QUOTE_ID).eq('email', CLIENT.email);

  // The firm shares again from the quote page.
  const firm = await newPage(browser);
  await login(firm, FIRM.email, FIRM.password);
  await firm.goto(`/quotes/${SENT_QUOTE_ID}`);
  await firm.getByRole('button', { name: 'Dela igen' }).first().click();
  await firm.locator('#customer-email').fill(typed);
  await firm.getByRole('button', { name: 'Dela offert' }).click();
  await expect(firm.getByText('Offert delad med kund!')).toBeVisible({ timeout: 15000 });

  const { data: invitation, error } = await firmDb
    .from('project_invitations')
    .select('email, token, status')
    .eq('related_quote_id', SENT_QUOTE_ID)
    .eq('email', CLIENT.email)
    .single();
  expect(error).toBeNull();
  expect(invitation?.email).toBe(CLIENT.email.toLowerCase());

  // The customer accepts and lands on the quote with her answer buttons.
  const client = await newPage(browser);
  await login(client, CLIENT.email, CLIENT.password);
  await client.goto(`/invitation?token=${invitation!.token}`);
  await client.getByRole('button', { name: /Acceptera/ }).first().click();
  await expect(client).toHaveURL(new RegExp(`/quotes/${SENT_QUOTE_ID}`), { timeout: 20000 });
  await expect(client.getByText('OFF-2026-001').first()).toBeVisible();
  await expect(client.getByText(/new row violates|row-level security/i)).toHaveCount(0);

  // Opening the project leads to the sent quote, never the ÄTA draft.
  await client.goto(`/projects/${PROJECT_ID}`);
  await expect(client).toHaveURL(new RegExp(`/quotes/${SENT_QUOTE_ID}`), { timeout: 20000 });

  // The draft is the firm's: the customer gets a sentence, not the document.
  await client.goto(`/quotes/${ATA_DRAFT_ID}`);
  await expect(client.getByText('Offerten går inte att öppna här')).toBeVisible({ timeout: 15000 });
});
