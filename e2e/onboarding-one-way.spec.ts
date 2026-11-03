/**
 * Onboarding after the grade 1 nov (Design/Granskning/2026-11-01-onboarding/betyg.md): one way in, only what
 * cannot be known is asked, and the first project points at one next thing.
 */
import { test, expect } from '@playwright/test';

test('Prova Renofine → Hemägare: ingen språkruta, ingen "Hur vill du börja?", kortet öppnas direkt', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/');
  await page.getByText(/^Prova Renofine/).filter({ visible: true }).first().click();
  await page.getByText('Hemägare', { exact: true }).first().click();
  await expect(page.getByTestId('new-project-card')).toBeVisible({ timeout: 25000 });
  await expect(page.getByText('Välj ditt språk')).toHaveCount(0);
  await expect(page.getByText('Hur vill du börja?')).toHaveCount(0);
});

test('tomma Mina projekt: en primär (Nytt projekt), tomvyn har en spökknapp till samma kort', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('renofine_guest_mode', JSON.stringify({ isGuest: true, guestId: 'guest_e2e_empty' }));
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
  });
  await page.goto('/start');
  const empty = page.getByTestId('projects-empty');
  await expect(empty).toContainText('Här är tomt än.');
  await expect(page.getByText('Skapa ditt första projekt')).toHaveCount(0);
  await empty.getByTestId('projects-empty-new').click();
  await expect(page.getByTestId('new-project-card')).toBeVisible();
});
