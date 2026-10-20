import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
test('smoke: demo planner opens on 5012', async ({ page }) => {
  await openDemoPlanner(page);
  const shapes = await page.evaluate(() => window.__rfEditorDebug!.getShapes());
  const byType: Record<string, number> = {};
  for (const s of shapes) byType[s.type] = (byType[s.type] ?? 0) + 1;
  console.log('SHAPES', JSON.stringify(byType));
  await page.screenshot({ path: 'results/smoke-demo.png' });
});
