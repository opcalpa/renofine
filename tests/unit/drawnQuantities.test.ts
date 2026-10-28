/**
 * Offertens "Antal ur ritningen" (takeoff-from-the-drawing step 4): floor,
 * wall and skirting, then a row per object sort in st; the firm's price when
 * the list has it, none otherwise.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawnQuantities } from '@/lib/drawnQuantities';
import { indexPrices, type PriceItem } from '@/lib/priceListCore';

const t = (_key: string, fallback: string) => fallback;
const price = (kind: PriceItem['kind'], key: string, p: number): PriceItem => ({ id: key, kind, key, title: key, unit: 'st', unitPriceExVat: p, hoursPerUnit: null });

test('a drawn kitchen gives work rows, then a row per object sort, priced from the list when it can', () => {
  const dims = {
    area_sqm: 8,
    takeoff: {
      floor_sqm: 8, wall_net_sqm: 23.9, skirting_m: 8.3, cornice_m: 12,
      objects: [
        { def: 'double_outlet', name_key: 'x', name: 'Dubbeluttag', count: 6 },
        { def: 'light_switch', name_key: 'y', name: 'Strömbrytare', count: 2 },
        { def: 'gone', name_key: 'z', name: 'Noll', count: 0 },
      ],
    },
  };
  const rows = drawnQuantities(dims, indexPrices([price('object', 'double_outlet', 450), price('work', 'floor_sqm', 300)]), t);
  assert.deepEqual(rows.map((r) => [r.label, r.value, r.unit, r.unitPriceExVat]), [
    ['Golv', 8, 'm2', 300],
    ['Vägg', 23.9, 'm2', null],
    ['List', 8.3, 'm', null],
    ['Dubbeluttag', 6, 'st', 450],
    ['Strömbrytare', 2, 'st', null],
  ]);
});

test('a room the planner never wrote gives nothing', () => {
  assert.deepEqual(drawnQuantities({ area_sqm: 9 }, indexPrices([]), t), []);
  assert.deepEqual(drawnQuantities(null, indexPrices([]), t), []);
});

test('a tile band in the room gives its own row, named by its height (F702)', () => {
  const ti = (_key: string, fallback: string, vars?: Record<string, string>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars?.[k] ?? '');
  const dims = { takeoff: { floor_sqm: 4.2, wall_net_sqm: 19.5, tile_sqm: 14.1, tile_height_mm: 2050, skirting_m: 0, objects: [] } };
  const rows = drawnQuantities(dims, indexPrices([price('work', 'tile_sqm', 1200)]), ti);
  const tile = rows.find((r) => r.key === 'tile');
  assert.equal(tile?.value, 14.1);
  assert.equal(tile?.unitPriceExVat, 1200);
  assert.match(tile?.label ?? '', /^Kakel till 2\s050 mm$/);
});
