/**
 * The Visa register: a group tick turns every detail off or on, a detail has
 * its own tick, and the sheets are presets over the register that still hide
 * the same object categories as before the register existed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MARK_KEYS,
  PLAN_LAYER_GROUPS,
  groupState,
  isDetailOn,
  planDetail,
  planGroup,
  setDetails,
  toggleGroup,
  type LayerSettings,
} from '@/components/floormap/editor/planLayers';
import { SHEETS, activeSheet, sheetSettings } from '@/components/floormap/editor/sheets';

const base: LayerSettings = {
  hiddenObjectCategories: [],
  showSurfacePatterns: true,
  showDimensions: true,
  showAreaLabels: true,
  gridVisible: true,
};
const apply = (s: LayerSettings, u: Partial<LayerSettings>): LayerSettings => ({ ...s, ...u });
// The new plan marks are new keys; 'surface' was in the lists before.
const categories = (hidden: string[]) => hidden.filter((k) => k === 'surface' || !MARK_KEYS.includes(k)).sort();

test('the groups are the ones the card names, in its order', () => {
  assert.deepEqual(PLAN_LAYER_GROUPS.map((g) => g.label), ['Inredning', 'Golv', 'El & tak', 'Mått', 'Rityta']);
  assert.deepEqual(planGroup('furnishing').details.map((d) => d.label), ['Fast inredning', 'Lösa möbler']);
  assert.deepEqual(planGroup('electrical').details.map((d) => d.label), ['Uttag och brytare', 'Belysning']);
});

test('every row says what it hides, never a category code name', () => {
  for (const d of PLAN_LAYER_GROUPS.flatMap((g) => g.details)) {
    assert.ok(d.hint.length > 10, d.id);
    assert.ok(!/furniture|kitchen|electrical|surface/.test(d.hint + d.label), d.id);
  }
});

test('unticking Inredning hides every furniture and fitting category, ticking it brings them back', () => {
  const off = apply(base, toggleGroup(base, planGroup('furnishing')));
  for (const cat of ['furniture', 'kitchen', 'plumbing', 'bathroom', 'appliances', 'structure', 'hvac', 'custom']) {
    assert.ok(off.hiddenObjectCategories.includes(cat), cat);
  }
  assert.deepEqual(groupState(off, planGroup('furnishing')), { on: 0, total: 2 });
  assert.equal(activeSheet(off), null);
  const on = apply(off, toggleGroup(off, planGroup('furnishing')));
  assert.deepEqual(on.hiddenObjectCategories, []);
  assert.equal(activeSheet(on)?.id, 'all');
});

test('a group partly on counts its details, and its tick hides the rest first, then brings all back', () => {
  let s = apply(base, toggleGroup(base, planGroup('floor')));
  assert.deepEqual(groupState(s, planGroup('floor')), { on: 0, total: 5 });
  assert.equal(s.showSurfacePatterns, false);
  s = apply(s, setDetails(s, [planDetail('floorPatterns')], true));
  assert.deepEqual(groupState(s, planGroup('floor')), { on: 1, total: 5 });
  assert.ok(isDetailOn(s, planDetail('floorPatterns')));
  assert.ok(!isDetailOn(s, planDetail('floorColour')));
  s = apply(s, toggleGroup(s, planGroup('floor')));
  assert.deepEqual(groupState(s, planGroup('floor')), { on: 0, total: 5 });
  s = apply(s, toggleGroup(s, planGroup('floor')));
  assert.deepEqual(groupState(s, planGroup('floor')), { on: 5, total: 5 });
});

test('the switches that were booleans stay booleans', () => {
  const s = apply(base, toggleGroup(base, planGroup('measures')));
  assert.equal(s.showDimensions, false);
  assert.equal(s.showAreaLabels, false);
  assert.ok(s.hiddenObjectCategories.includes('dimensionChains'));
  const g = apply(base, toggleGroup(base, planGroup('canvas')));
  assert.equal(g.gridVisible, false);
});

test('the sheets hide the same object categories as before the register', () => {
  const before: Record<string, { hidden: string[]; focus?: string[] }> = {
    all: { hidden: [] },
    plan: { hidden: ['surface', 'electrical', 'lighting'] },
    floor: { hidden: ['furniture', 'electrical', 'lighting'] },
    electrical: { hidden: ['surface'], focus: ['electrical', 'lighting'] },
  };
  for (const sheet of SHEETS) {
    assert.deepEqual(categories(sheet.hidden), [...before[sheet.id].hidden].sort(), sheet.id);
    assert.deepEqual(sheet.focus, before[sheet.id].focus, sheet.id);
  }
});

test('Mått and Rityta survive a sheet change and never make a sheet "Eget urval"', () => {
  const s = apply(base, setDetails(base, [planDetail('dimensionChains')], false));
  assert.equal(activeSheet(s)?.id, 'all');
  const floor = SHEETS.find((x) => x.id === 'floor')!;
  const next = apply(s, sheetSettings(floor, s.hiddenObjectCategories));
  assert.ok(next.hiddenObjectCategories.includes('dimensionChains'));
  assert.equal(activeSheet(next)?.id, 'floor');
});
