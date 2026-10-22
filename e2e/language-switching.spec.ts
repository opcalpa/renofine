import { test, expect } from '@playwright/test';
import { login, requireAuth } from './helpers/auth';

/** The language lives in the account menu (the avatar), under Språk / Language. */
test.describe('Language switching', () => {
  test.beforeEach(async ({ page }) => {
    requireAuth();
    await login(page);
    // /start hops into the last project on load: let that land before a menu is opened, or the hop closes it.
    await page.waitForURL(/\/projects\//, { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
  });

  test('can switch to English and Swedish', async ({ page }) => {
    const pick = async (menuName: RegExp, language: string) => {
      await page.getByTestId('user-menu').first().click();
      await page.getByRole('menuitem', { name: menuName }).hover();
      await page.getByRole('menuitemradio', { name: new RegExp(language) }).click();
    };
    await pick(/Språk|Language/, 'English|Engelska');
    await expect(page.getByTestId('user-menu').first()).toHaveAttribute('aria-label', 'Account, language and settings');
    await pick(/Language|Språk/, 'Svenska|Swedish');
    await expect(page.getByTestId('user-menu').first()).toHaveAttribute('aria-label', 'Konto, språk och inställningar');
  });
});
