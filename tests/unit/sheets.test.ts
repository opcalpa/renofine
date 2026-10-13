/**
 * A sheet is a preset over the view switches, and the active sheet is read
 * back from the switches: pick one and it is active, flip a switch by hand
 * and no sheet claims the view.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHEETS, activeSheet, sheetSettings } from '@/components/floormap/editor/sheets';

const base = { hiddenObjectCategories: [] as string[], showSurfacePatterns: false };

test('every sheet is active right after it is picked', () => {
  for (const sheet of SHEETS) {
    const settings = { ...base, ...sheetSettings(sheet) } as typeof base;
    assert.equal(activeSheet(settings)?.id, sheet.id);
  }
});

test('the default view (nothing hidden) is "Alla lager"', () => {
  assert.equal(activeSheet({ hiddenObjectCategories: [], showSurfacePatterns: true })?.id, 'all');
});

test('a switch flipped by hand leaves no sheet active', () => {
  const floor = { ...base, ...sheetSettings(SHEETS.find((s) => s.id === 'floor')!) } as typeof base;
  assert.equal(activeSheet({ ...floor, hiddenObjectCategories: [...floor.hiddenObjectCategories, 'kitchen'] }), null);
  assert.equal(activeSheet({ ...floor, showSurfacePatterns: false }), null);
});

test('the floor sheet hides loose furniture and electrics, keeps the floors', () => {
  const s = sheetSettings(SHEETS.find((x) => x.id === 'floor')!);
  assert.ok(s.hiddenObjectCategories!.includes('furniture') && s.hiddenObjectCategories!.includes('electrical'));
  assert.ok(!s.hiddenObjectCategories!.includes('surface'));
});
