/**
 * Hantverkarens tråd (nattprov 3 nov, jobb 4). Piotr asked about the grout, reloaded, and both his question and
 * Marek's answer were gone; Oleksandr's "2 sacks, not 3" became a second order; "klart" with no task became a
 * completion of nothing; and a completion from 23:57 had left Från fältet by morning.
 *
 * Runs on the nattprov project with Piotr's link and Marek (E2E_FIRM_*). Everything it changes it puts back:
 * the VVS task returns to planned, the purchase suggestion is never ordered.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const PROJECT_ID = '3b199b61-9416-4bf2-8d19-2a1774e57d56'; // "Lind, Katarina Bangata 21: badrum + kök"
const URL = process.env.VITE_SUPABASE_URL ?? '';
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? '';

test.skip(!FIRM.email || !URL, 'E2E_FIRM_* / VITE_SUPABASE_* not set');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

async function firmSession(page: Page) {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await login(page, FIRM.email, FIRM.password);
  const jwt = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    return key ? (JSON.parse(localStorage.getItem(key) ?? '{}').access_token as string) : '';
  });
  const rest = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    return res.status === 204 ? null : res.json();
  };
  const [piotr] = await rest(
    `worker_access_tokens?select=token,assigned_task_ids&worker_name=eq.Piotr&project_id=eq.${PROJECT_ID}&revoked_at=is.null`
  );
  return { rest, token: piotr.token as string };
}

async function report(token: string, fields: Record<string, string>) {
  const fd = new FormData();
  fd.append('token', token);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const res = await fetch(`${URL}/functions/v1/worker-send-report`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ANON}`, apikey: ANON },
    body: fd,
  });
  expect(res.ok).toBe(true);
  return res.json();
}

/** The report's card in "Väntar på dig": behind "Visa N till" and "Visa" when others wait longer. */
async function openWaiting(page: Page, text: string): Promise<Locator> {
  const waiting = page.getByTestId('waiting-on-you');
  await expect(waiting).toBeVisible({ timeout: 40_000 });
  const more = waiting.getByRole('button', { name: /^Visa \d+ till$/ });
  if (await more.count()) await more.click();
  const row = waiting.getByTestId('waiting-field').filter({ hasText: text });
  const open = waiting.getByTestId('waiting-field-open').filter({ hasText: text });
  await expect(row.or(open).first()).toBeVisible({ timeout: 25_000 });
  if (await row.count()) await row.first().getByRole('button', { name: 'Visa' }).click();
  await expect(open).toBeVisible();
  return open;
}

test("the builder's answer reaches the worker under the question", async ({ page, browser }) => {
  const { token } = await firmSession(page);
  const stamp = `e2e-${Date.now()}`;
  await report(token, { text: `Czy listwa ${stamp} ma być biała?` });

  await page.goto(`/projects/${PROJECT_ID}`);
  const card = await openWaiting(page, stamp);
  await card.getByRole('button', { name: 'Svara' }).click();
  await card.getByPlaceholder('Skriv ditt svar…').fill(`Vit, ${stamp}.`);
  await card.getByRole('button', { name: 'Skicka' }).click();
  await expect(page.getByTestId('waiting-on-you').getByText(stamp)).toHaveCount(0, { timeout: 10000 });

  const worker = await browser.newPage();
  await worker.goto(`/w/${token}`);
  // The conversation lives behind Fråga at the bottom (beslut 18 nov § 2).
  await worker.getByTestId('worker-open-ask').click({ timeout: 25000 });
  const entry = worker.getByTestId('worker-thread').locator('li').filter({ hasText: stamp });
  await expect(entry).toBeVisible({ timeout: 25000 });
  await expect(entry.getByTestId('worker-thread-reply')).toContainText('Marek');
  await worker.close();
});

test('a purchase read from the words is offered, never ordered', async ({ page }) => {
  const { rest, token } = await firmSession(page);
  const data = await report(token, { text: 'Przepraszam, potrzebuję 2 worki kleju do płytek, nie 3, dzięki' });
  expect(data.parts.some((p: { kind: string }) => p.kind === 'purchase')).toBe(false);
  expect(data.suggestions.some((p: { kind: string }) => p.kind === 'purchase')).toBe(true);
  const ordered = await rest(`materials?select=id&report_id=eq.${data.reportId}`);
  expect(ordered).toHaveLength(0);
});

test('"gotowe" with no task asks which; the builder approves or sends it back from Från fältet', async ({ page }) => {
  const { rest, token } = await firmSession(page);
  const [vvs] = await rest(`tasks?select=id,title,status,progress&project_id=eq.${PROJECT_ID}&title=eq.VVS - Badrum`);
  try {
    const data = await report(token, { text: 'Wszystko gotowe na dziś, sprzątnięte i zamknięte.' });
    expect(data.parts.some((p: { kind: string }) => p.kind === 'done')).toBe(false);
    expect(data.suggestions.some((p: { kind: string }) => p.kind === 'done')).toBe(true);

    await report(token, { confirmReportId: data.reportId, done: 'true', taskId: vvs.id });
    const [after] = await rest(`tasks?select=status&id=eq.${vvs.id}`);
    expect(after.status).toBe('awaiting_review');

    await page.goto(`/projects/${PROJECT_ID}`);
    const card = await openWaiting(page, 'VVS - Badrum');
    const row = card.getByTestId('field-inbox-review').filter({ hasText: 'VVS - Badrum' });
    await expect(row).toBeVisible({ timeout: 25000 });
    await row.getByRole('button', { name: 'Inte än' }).click();
    await expect(row).toHaveCount(0, { timeout: 10000 });
    const [back] = await rest(`tasks?select=status&id=eq.${vvs.id}`);
    expect(back.status).toBe('in_progress');
  } finally {
    await rest(`tasks?id=eq.${vvs.id}`, { method: 'PATCH', body: JSON.stringify({ status: vvs.status, progress: vvs.progress }) });
  }
});

test('material from the field: "Jag köper" approves it and tells the worker in the same conversation', async ({ page, browser }) => {
  const { token, rest } = await firmSession(page);
  const stamp = `e2e-${Date.now()}`;
  await report(token, { text: `Målartejp ${stamp}`, purchaseItems: JSON.stringify([{ name: `Målartejp ${stamp}`, quantity: 3 }]) });

  await page.goto(`/projects/${PROJECT_ID}`);
  const card = await openWaiting(page, stamp);
  await card.getByTestId('field-purchase-i-buy').click();
  await expect
    .poll(async () => ((await rest(`materials?select=status&name=ilike.*${stamp}*`)) as { status: string }[])[0]?.status, { timeout: 15000 })
    .toBe('approved');

  const worker = await browser.newPage();
  await worker.goto(`/w/${token}`);
  await worker.getByTestId('worker-open-ask').click({ timeout: 25000 });
  const entry = worker.getByTestId('worker-thread').locator('li').filter({ hasText: stamp });
  await expect(entry.getByTestId('worker-thread-reply')).toContainText(/Jag köper|Kupię|Kupuję|I'll buy/i, { timeout: 25000 });
  await worker.close();
});
