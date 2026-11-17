import { test, expect } from '@playwright/test';

/**
 * PLG-domen 1 nov: a guest's dropped files are kept only with an account, so the card asks for an e-mail
 * once, right after the drop, and nowhere else. The sign-in endpoint is stubbed: the test never creates a
 * user in the live project (an address that "already has an account" gets its link, the answer says so).
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('renofine_guest_mode', JSON.stringify({ isGuest: true, guestId: 'guest_e2e' }));
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
  });
});

test('a guest who drops a file is asked for an e-mail in the card, once', async ({ page }) => {
  await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.goto('/start');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible({ timeout: 25000 });
  // The guest line is quiet: no second call to sign up on the page.
  await expect(page.getByText('Sparas i den här webbläsaren.')).toBeVisible();

  await page.getByText('Nytt projekt', { exact: true }).first().click();
  const card = page.getByTestId('new-project-card');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('new-project-keep')).toHaveCount(0);

  await card.locator('input[type="file"]').first().setInputFiles({
    name: 'beskrivning.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Badrum: nytt kakel, ny dusch. Kök: måla väggarna.'),
  });
  const keep = page.getByTestId('new-project-keep');
  await expect(keep).toBeVisible({ timeout: 60000 });
  await expect(keep).toContainText('Din fil sparas bara med ett konto. Mejl räcker, inget lösenord.');
  // Atlas 17 nov (Carl): the address is asked in the step where the files are wanted kept, Skapa itself.
  // One primary, and it says it saves; creating without the files is the quiet way past.
  const primary = card.locator('.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText('Spara och skapa projektet');
  await expect(primary).toBeDisabled();
  await expect(page.getByTestId('new-project-create-without')).toHaveText('Skapa utan filerna');

  await page.getByTestId('new-project-keep-email').fill('finns-redan@example.com');
  await primary.click();
  await expect(page.getByTestId('new-project-keep-answer')).toContainText('Vi har mejlat en inloggningslänk');
});
