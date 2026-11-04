import { test, expect, type Page } from '@playwright/test';

/**
 * End-to-end of the Renaida project-creation dialog via the guest path (no
 * credentials): drives the real UI through the guided flow and asserts a
 * project is actually born. The 'other' project type has no add-ons step, so
 * the flow completes without any parse/suggest call. The Fas C+ critic call
 * IS stubbed per test (deterministic — never depends on live LLM output):
 * empty flags → silent auto-skip; one flag → the accept path.
 */

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function stubCritic(page: Page, flags: unknown[]) {
  await page.route('**/functions/v1/renaida-critic', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 200, headers: CORS_HEADERS, body: 'ok' });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({ flags }),
    });
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'renofine_guest_mode',
      JSON.stringify({ isGuest: true, guestId: 'guest_e2e' }),
    );
    localStorage.setItem('i18nextLng', 'sv');
    // Skip the first-run welcome/language modal so we land straight on Projects.
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
  });
});

/** Walk the dialog up to (and past) the budget step. */
async function walkToBudget(page: Page) {
  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });

  // Open the dialog (icon + span button — match by its visible text).
  await page.getByText('Nytt projekt', { exact: true }).first().click();
  // The card first (beslut 1 nov § 1); the chat is one link away.
  await page.getByTestId('new-project-chat').click();

  // describe → skip to the guided questions.
  await page.getByRole('button', { name: 'Guida mig i stället' }).click();

  // type → "Annat" (no add-ons step for this type).
  await page.getByRole('button', { name: 'Annat', exact: true }).click();

  // scope (multi-select) → pick one work type, then continue.
  await page.getByRole('button', { name: 'El', exact: true }).click();
  await page.getByRole('button', { name: /Fortsätt/ }).click();

  // A task with its source chip should now be in the live preview.
  await expect(page.getByText('El', { exact: false }).first()).toBeVisible();

  // Skip the remaining optional steps.
  await page.getByRole('button', { name: 'Vet inte än' }).click(); // size
  await page.getByRole('button', { name: 'Hoppa över' }).click(); // address
  await page.getByRole('button', { name: 'Ingen budget än' }).click(); // budget
}

test('guest builds a project through the Renaida dialog (clean critic → silent skip)', async ({ page }) => {
  await stubCritic(page, []);
  await walkToBudget(page);

  // Clean check → reassurance line, no question, straight to create.
  await expect(page.getByText(/dubbelkollade planen/)).toBeVisible({ timeout: 15000 });

  // Create → a guest project is born and we navigate into it.
  await page.getByRole('button', { name: 'Skapa projektet' }).click();
  await page.waitForURL(/\/projects\//);

  // The guest project persisted to localStorage.
  const projectCount = await page.evaluate(() => {
    const raw = localStorage.getItem('renofine_guest_projects');
    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
  });
  expect(projectCount).toBeGreaterThan(0);
});

test('critic flag renders with its reason and lands as a draft row when accepted', async ({ page }) => {
  await stubCritic(page, [
    { label: 'Tätskikt', workType: 'kakel', roomName: null, reason: 'Krävs i våtrum' },
  ]);
  await walkToBudget(page);

  // The flag chip shows label + reason.
  await expect(page.getByRole('button', { name: /Tätskikt/ })).toBeVisible();
  await expect(page.getByText('Krävs i våtrum')).toBeVisible();

  // Accept it → the row joins the draft (visible in the live preview).
  await page.getByRole('button', { name: /Tätskikt/ }).click();
  await page.getByRole('button', { name: /Lägg till/ }).click();
  await expect(page.getByText('Tätskikt', { exact: true }).first()).toBeVisible();

  // Flow completes and the project is born with the critic row included.
  await page.getByRole('button', { name: 'Skapa projektet' }).click();
  await page.waitForURL(/\/projects\//);
  const hasCriticTask = await page.evaluate(() => {
    const projects = JSON.parse(localStorage.getItem('renofine_guest_projects') ?? '[]') as Array<{ id: string }>;
    if (projects.length === 0) return false;
    return projects.some((p) => {
      const raw = localStorage.getItem(`renofine_guest_tasks_${p.id}`);
      return raw ? (JSON.parse(raw) as Array<{ title?: string }>).some((t) => t.title?.startsWith('Tätskikt')) : false;
    });
  });
  expect(hasCriticTask).toBe(true);
});

test('addons suggestions render despite network latency (effect self-cancel regression)', async ({ page }) => {
  // 300ms delay: the response must survive the loading re-render — the old
  // cancelled+loading-in-deps effect threw it away and the spinner hung forever.
  await page.route('**/functions/v1/renaida-suggest', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({
      status: 200,
      headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({ suggestions: [{ label: 'Golvvärme', workType: 'el' }] }),
    });
  });
  await stubCritic(page, []);

  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });
  await page.getByText('Nytt projekt', { exact: true }).first().click();
  // The card first (beslut 1 nov § 1); the chat is one link away.
  await page.getByTestId('new-project-chat').click();
  await page.getByRole('button', { name: 'Guida mig i stället' }).click();
  await page.getByRole('button', { name: 'Badrum', exact: true }).click();
  await page.getByRole('button', { name: /Kakel/ }).first().click();
  await page.getByRole('button', { name: /Fortsätt/ }).click();

  // The LLM chip appears after the delayed response, can be accepted, and the
  // task joins the draft.
  await page.getByRole('button', { name: 'Golvvärme' }).click();
  await page.getByRole('button', { name: /Fortsätt/ }).click();
  await expect(page.getByText('Vet inte än')).toBeVisible(); // advanced to size
});

test('projektets namn skrivs i förhandsvisningen och följer med när projektet skapas (Cowork F501)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubCritic(page, []);
  await walkToBudget(page);
  const name = page.getByTestId('renaida-project-name');
  await name.fill('Cowork-test – varv 6');
  await page.getByRole('button', { name: 'Skapa projektet' }).click();
  await page.waitForURL(/\/projects\//);
  const names = await page.evaluate(() => {
    const raw = localStorage.getItem('renofine_guest_projects');
    return raw ? (JSON.parse(raw) as { name?: string }[]).map((p) => p.name) : [];
  });
  expect(names).toContain('Cowork-test – varv 6');
});

test('Nytt projekt är ett kort: adress och vad i punkter, Skapa öppnar projektet med ett namn ur det (beslut 1 nov § 1)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The text reader answers with nothing it is sure of: the project is still born, named from the words.
  await page.route('**/functions/v1/parse-renovation-description', (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 200, headers: CORS_HEADERS, body: 'ok' })
      : route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-type': 'application/json' }, body: JSON.stringify({ result: null }) })
  );
  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });
  await page.getByText('Nytt projekt', { exact: true }).first().click();
  const card = page.getByTestId('new-project-card');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('new-project-drop')).toBeVisible();
  // A homeowner is not asked who the customer is.
  await expect(card.getByTestId('new-project-customer')).toHaveCount(0);
  if (process.env.RF_SHOTS) await page.waitForTimeout(600), await page.screenshot({ path: `${process.env.RF_SHOTS}/new-project-card.png` });
  await card.getByTestId('new-project-address').fill('Odengatan 45, Stockholm');
  await card.locator('textarea').fill('- nytt kök\n- måla väggarna');
  // The one primary button creates; no question in the way.
  const primary = card.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await primary.click();
  await page.waitForURL(/\/projects\//, { timeout: 20000 });
  const names = await page.evaluate(() => {
    const raw = localStorage.getItem('renofine_guest_projects');
    return raw ? (JSON.parse(raw) as { name?: string }[]).map((p) => p.name) : [];
  });
  expect(names).toContain('Nytt kök, Odengatan 45');
});

test('ett foto i kortet får alltid ett svar, aldrig tystnad (blind granskning 1 nov)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The reader is not reached here (no model in e2e): what matters is that the card says what happened.
  await page.route('**/functions/v1/**', (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 200, headers: CORS_HEADERS, body: 'ok' })
      : route.fulfill({ status: 500, headers: CORS_HEADERS, body: '{"error":"e2e"}' })
  );
  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });
  await page.getByText('Nytt projekt', { exact: true }).first().click();
  const card = page.getByTestId('new-project-card');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), card.getByTestId('new-project-pick-files').click()]);
  await chooser.setFiles('e2e/fixtures/maklarbild-tre-rum.png');
  await expect(card.getByTestId('new-project-note')).toBeVisible({ timeout: 20000 });
  await expect(card.getByTestId('new-project-note')).not.toBeEmpty();
});

test('det man skriver i Vad syns i förhandsvisningen innan Skapa, med mått och egna ord (blind granskning 1 nov)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let calls = 0;
  await page.route('**/functions/v1/parse-renovation-description', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS_HEADERS, body: 'ok' });
    calls += 1;
    return route.fulfill({
      status: 200,
      headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({
        propertyType: null, floors: null, totalAreaSqm: null, summary: '', otherSpaces: [], globalWorkTypes: [],
        rooms: [{ nameKey: 'bathroom', name: 'Badrum', suggestedWorkTypes: ['vvs', 'kakel'], taskTitles: { vvs: 'Ny dusch', kakel: 'Kakla duschväggarna' } }],
      }),
    });
  });
  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });
  await page.getByText('Nytt projekt', { exact: true }).first().click();
  const card = page.getByTestId('new-project-card');
  await card.locator('textarea').fill('Badrummet är 2,4 gånger 1,8. Ny dusch och kakel.');
  // The preview fills when the typing pauses, before anything is created.
  await expect(page.getByText('Ny dusch, Badrum')).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Kakla duschväggarna, Badrum')).toBeVisible();
  await expect(page.getByText(/4,3\s*m²/).first()).toBeVisible();
  await card.locator('button.bg-primary').click();
  await page.waitForURL(/\/projects\//, { timeout: 20000 });
  // Skapa used the read it already had: one call for the text, not two.
  expect(calls).toBe(1);
  await expect(page.getByText('Ny dusch, Badrum').first()).toBeVisible({ timeout: 10000 });
  // In the jobs table the room column says Badrum, so the title does not say it again.
  await expect(page.getByRole('button', { name: 'Ny dusch', exact: true }).first()).toBeVisible();
});
