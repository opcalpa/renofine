/**
 * Instruktioner i marginalen (work-instructions-callout-layer steg 1, nivå 2 punkt 9): en instruktion
 * skriven i Objektdetaljer står i planens marginal med en streckad linje till skåpet när Visning →
 * Instruktioner är på; klick på noten markerar skåpet; av = inga noter.
 */
import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const NOTE = 'Förbered el i skåpet för fläkten';

/**
 * The demo planner with the example's own instructions taken off (it carries one in every room since 23 nov, which
 * turns the margin into a numbered list): these tests are about the one note the user writes.
 */
async function openDemoWithoutNotes(page: import('@playwright/test').Page) {
  await openDemoPlanner(page);
  await page.evaluate(() => {
    const d = window.__rfEditorDebug as unknown as {
      getShapes: () => { id: string; notes?: string }[];
      execute: (n: string, p: Record<string, unknown>) => unknown;
    };
    for (const s of d.getShapes()) if (s.notes) d.execute('shape.update', { id: s.id, updates: { notes: '' } });
  });
}

test('en instruktion på ett skåp står i marginalen med en linje dit, och klick på noten markerar skåpet', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoWithoutNotes(page);
  const cabinet = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; name?: string; metadata?: Record<string, unknown> }[];
    return shapes.find((s) => s.metadata?.isUnifiedObject && /skåp/i.test(s.name ?? ''))!.id;
  });
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), cabinet);
  await page.getByTestId('open-object-details').click();
  await page.getByText('Instruktion', { exact: true }).click();
  await page.getByTestId('object-instruction').fill(NOTE);
  await page.getByTestId('object-instruction').blur();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; notes?: string }[]).find((s) => s.id === id)?.notes, cabinet)).toBe(NOTE);
  await page.keyboard.press('Escape');

  await expect(page.getByTestId('instruction-callout')).toHaveCount(0);
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-instructions').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const note = page.getByTestId('instruction-callout');
  await expect(note.getByTestId('instruction-callout-text')).toHaveText(NOTE);
  // The note says what it is about: its line may cross another detail on the way.
  await expect(note.getByTestId('instruction-callout-label')).toHaveText(/skåp/i);
  await expect(page.getByTestId('instruction-callouts').locator('line')).toHaveCount(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/instruktioner-marginal.png` });

  await page.evaluate(() => window.__rfEditorDebug!.select!([]));
  await note.click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection!())).toEqual([cabinet]);

  // 3D: the note stands in the margin with its line to the object, wherever the camera is.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('instruction-callout-text')).toHaveText(NOTE, { timeout: 60000 });
  if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${SHOTS}/instruktioner-3d.png` }); }
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();

  // The wall view of the cabinet's wall draws the same note beside it.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.getByTestId('instruction-callout-text')).toHaveText(NOTE);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/instruktioner-vaggvy.png` });

  // The icon beside Visa hides the notes in one click and shows them again (Carl 16 nov).
  const toggle = page.getByTestId('instructions-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.getByTestId('instruction-callout')).toHaveCount(0);
  await toggle.click();
  await expect(page.getByTestId('instruction-callout-text')).toHaveText(NOTE);
  if (SHOTS) await page.locator('header').first().screenshot({ path: `${SHOTS}/instruktioner-ikon-topbar.png` });
});

test('ett rums instruktion står i marginalen med rummets namn, och knappen i 3D slår av noterna', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoWithoutNotes(page);
  const room = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; type: string; name?: string }[];
    return shapes.find((s) => s.type === 'room' && /hall/i.test(s.name ?? ''))!.id;
  });
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), room);
  await page.getByTestId('open-room-details').click();
  await page.getByText('Instruktion', { exact: true }).click();
  await page.getByTestId('object-instruction').fill('Skydda parketten under rivningen');
  await page.getByTestId('object-instruction').blur();
  await page.keyboard.press('Escape');

  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-instructions').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await expect(page.getByTestId('instruction-callout-label')).toHaveText(/hall/i);
  await expect(page.getByTestId('instruction-callout-text')).toHaveText('Skydda parketten under rivningen');

  // 3D: the room's note points at its floor.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('instruction-callout-text')).toHaveText('Skydda parketten under rivningen', { timeout: 60000 });
  if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${SHOTS}/instruktioner-rum-3d.png` }); }
  // The same Visa menu as on the plan, the same switch (one place, avskalning 31 okt).
  await page.getByTestId('sheet-picker').click();
  const toggle = page.getByTestId('view-instructions');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.getByTestId('instruction-callout')).toHaveCount(0);

  // The wall view of the hall carries the room's note at the floor line.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-instructions').click();
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), room);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.getByTestId('instruction-callout-text')).toHaveText('Skydda parketten under rivningen');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/instruktioner-rum-vaggvy.png` });
});
