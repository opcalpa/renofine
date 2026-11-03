/**
 * Förhandsvisningen i Delning är kundens (nattprov 3 nov, nattprov-kundvyns-forhandsvy-ar-inte-kundens). Marek saw
 * the workers' chat in Polish and Ukrainian under "Förhandsvyn nedan visar exakt det dessa personer ser" and believed
 * Anna read it. RLS gives the customer only comments marked for her; the preview now filters the same way and has no
 * box to write in. Test accounts only (E2E_FIRM_* = Marek in .env.local), reads only.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const PROJECT_ID = '3b199b61-9416-4bf2-8d19-2a1774e57d56'; // "Lind, Katarina Bangata 21: badrum + kök"

test.skip(!FIRM.email, 'E2E_FIRM_* not set');
test.setTimeout(90_000);

test("the customer view preview shows the customer's messages, not the workers'", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await login(page, FIRM.email, FIRM.password);
  await page.goto(`/projects/${PROJECT_ID}?tab=sharing`);
  const chat = page.locator('#project-chat');
  await expect(chat.getByText(/Lägesrapport 3 nov, hej Anna!/)).toBeVisible({ timeout: 25000 });
  await expect(chat.getByText('Zdjęcie testowe, pomyłka.')).toHaveCount(0);
  await expect(chat.getByText(/Jutro zaczynam o 7/)).toHaveCount(0);
  await expect(chat.getByText(/Потрібно ще 2 мішки клею/)).toHaveCount(0);
  await expect(chat.getByRole('textbox')).toHaveCount(0);
});
