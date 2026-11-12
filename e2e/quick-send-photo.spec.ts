/**
 * Skicka ett foto till hantverkaren (kilen 12 nov): Fota, skriv, vem, skickat.
 * The owner on a phone opens "Skicka ett foto" on Översikt, picks a photo, taps it twice (pins 1 and 2),
 * writes, keeps the person already picked (the latest link) and presses the one green button. The job lands
 * in Piotr's existing link: his page shows the text and the photo with 1 and 2. The customer's "Denna vecka"
 * does not list it. Throwaway project on the e2e Pro account, removed after.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { signIn } from '../evals/lib/rag-env.mjs';

const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test.describe('Send a photo to a worker', () => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_* not set');
  test.setTimeout(150_000);
  test.use({ viewport: { width: 390, height: 844 } });

  let projectId = '';
  let token = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sb: any;
  const stamp = `e2e-${Date.now()}`;

  test.beforeAll(async () => {
    const session = await signIn('pro');
    sb = session.sb;
    const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
    projectId = (must(await sb.from('projects').insert({ name: 'e2e: skicka ett foto', owner_id: session.profileId, status: 'active' }).select('id').single()) as { id: string }).id;
    token = (must(await sb.from('worker_access_tokens').insert({
      project_id: projectId, created_by_user_id: session.profileId, worker_name: 'Piotr', worker_language: 'sv',
      worker_email: `piotr+${stamp}@example.com`, assigned_task_ids: [],
    }).select('token').single()) as { token: string }).token;
  });

  test.afterAll(async () => {
    if (!projectId) return;
    const { data: files } = await sb.storage.from('project-files').list(`projects/${projectId}/worker-instructions`, { limit: 100 });
    for (const dir of files ?? []) {
      const { data: inner } = await sb.storage.from('project-files').list(`projects/${projectId}/worker-instructions/${dir.name}`);
      const paths = (inner ?? []).map((f: { name: string }) => `projects/${projectId}/worker-instructions/${dir.name}/${f.name}`);
      if (paths.length) await sb.storage.from('project-files').remove(paths);
    }
    await sb.from('worker_access_tokens').delete().eq('project_id', projectId);
    await sb.from('tasks').delete().eq('project_id', projectId);
    await sb.from('projects').delete().eq('id', projectId);
  });

  test('photo, two pins, text, the green button: Piotr gets it in his link with 1 and 2 on the photo', async ({ page, browser }) => {
    await login(page, PRO_EMAIL, PRO_PASSWORD);
    await page.goto(`/projects/${projectId}?tab=overview`);

    await page.getByRole('button', { name: /Send a photo|Skicka ett foto/ }).click();
    await page.locator('[data-testid="quick-send"] input[type=file]').setInputFiles('public/images/carl-palmquist-bw.jpg');
    const photo = page.locator('img[src^="blob:"]').last();
    await expect(photo).toBeVisible();
    await photo.click({ position: { x: 80, y: 120 } });
    await photo.click({ position: { x: 200, y: 220 } });
    const text = page.getByLabel(/What should be done\?|Vad ska göras\?/);
    await expect(text).toHaveValue(/^1 ?\n2 $/);
    await text.fill(`1 Byt kranen ${stamp}\n2 Behåll fogen`);

    // Piotr is picked already (the only link); the one primary button sends.
    await expect(page.getByRole('button', { name: 'Piotr', pressed: true })).toBeVisible();
    const send = page.locator('[data-testid="quick-send"] button.bg-primary');
    await expect(send).toHaveCount(1);
    await send.click();
    await expect(page.getByText(/Sent to Piotr|Skickat till Piotr/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/same link as before|samma länk som förut/)).toBeVisible();

    // The same job again within the hour asks first.
    await page.getByRole('button', { name: /Send another photo|Skicka ett foto till/ }).click();
    await page.locator('[data-testid="quick-send"] input[type=file]').setInputFiles('public/images/carl-palmquist-bw.jpg');
    await page.getByLabel(/What should be done\?|Vad ska göras\?/).fill(`1 Byt kranen ${stamp}\n2 Behåll fogen`);
    await page.locator('[data-testid="quick-send"] button.bg-primary').click();
    await expect(page.getByText(/got the same job|fick samma jobb/)).toBeVisible({ timeout: 15_000 });

    const { data: tasks } = await sb.from('tasks').select('id, shown_to_customer').eq('project_id', projectId);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].shown_to_customer).toBe(false);

    // The customer's view (the owner's preview of it under Delning) does not list the work order.
    await page.goto(`/projects/${projectId}?tab=sharing`);
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(3000);
    await expect(page.getByText(`Byt kranen ${stamp}`)).toHaveCount(0);

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const worker = await ctx.newPage();
      await worker.goto(`/w/${token}`);
      await expect(worker.getByText(`Byt kranen ${stamp}`).first()).toBeVisible({ timeout: 45_000 });
      await expect(worker.getByRole('button', { name: '1', exact: true })).toBeVisible();
      await expect(worker.getByRole('button', { name: '2', exact: true })).toBeVisible();
    } finally {
      await ctx.close();
    }
  });
});
