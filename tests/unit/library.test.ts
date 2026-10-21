/**
 * The intake check for the object library (object-library-intake-flow): every
 * object has a unique id, a name in English and Swedish, and — when the
 * grammar draws it — a plan and a wall view with real numbers in them. A new
 * object that forgets one of these fails here, not in somebody's drawing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import en from '@/i18n/locales/en.json';
import sv from '@/i18n/locales/sv.json';
import { ELECTRICAL_OBJECTS } from '@/components/floormap/objectLibrary/definitions/electrical';
import { KITCHEN_OBJECTS } from '@/components/floormap/objectLibrary/definitions/kitchen';
import { PLUMBING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/plumbing';
import { FURNITURE_OBJECTS } from '@/components/floormap/objectLibrary/definitions/furniture';
import { HEATING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/heating';
import { BUILDING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/building';
import { CUSTOM_OBJECTS } from '@/components/floormap/objectLibrary/definitions/custom';
import { elevationPrims, planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';

const ALL = [...ELECTRICAL_OBJECTS, ...KITCHEN_OBJECTS, ...PLUMBING_OBJECTS, ...FURNITURE_OBJECTS, ...HEATING_OBJECTS, ...BUILDING_OBJECTS, ...CUSTOM_OBJECTS];

const lookup = (dict: unknown, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), dict);

const numbersOf = (p: Prim): number[] =>
  Object.values(p).flatMap((v) => (typeof v === 'number' ? [v] : Array.isArray(v) ? v : []));

test('every object id is unique', () => {
  const seen = new Set<string>();
  for (const def of ALL) {
    assert.ok(!seen.has(def.id), `duplicate id ${def.id}`);
    seen.add(def.id);
  }
});

test('every object is named in English and Swedish', () => {
  for (const def of ALL) {
    assert.equal(typeof lookup(en, def.nameKey), 'string', `en.json lacks ${def.nameKey}`);
    assert.equal(typeof lookup(sv, def.nameKey), 'string', `sv.json lacks ${def.nameKey}`);
  }
});

test('every grammar object draws in plan and wall view, outline first, no NaN', () => {
  for (const def of ALL.filter((d) => d.grammar)) {
    const { width: w, depth, height } = def.dimensions;
    const ctx = { bottomMM: def.wallBehavior.defaultElevationMM };
    for (const [view, prims] of [
      ['plan', planPrims(def.grammar!, { w, d: depth }, ctx)],
      ['wall view', elevationPrims(def.grammar!, { w, d: height }, ctx)],
    ] as const) {
      assert.ok(prims.length > 0, `${def.id}: empty ${view}`);
      assert.ok(prims[0].t !== 'code' && prims[0].t !== 'pattern', `${def.id}: ${view} must start with its outline`);
      for (const p of prims) {
        assert.ok(numbersOf(p).every(Number.isFinite), `${def.id}: ${view} has a non-finite number in ${p.t}`);
      }
    }
  }
});

test('an object hung above the floor attaches to a wall', () => {
  for (const def of ALL) {
    // A ceiling fitting (a lowered ceiling) hangs from the ceiling, not from a wall.
    if (def.wallBehavior.defaultElevationMM > 0 && def.category !== 'electrical' && def.wallBehavior.mount !== 'ceiling') {
      assert.ok(def.wallBehavior.attachesToWall, `${def.id} hangs at ${def.wallBehavior.defaultElevationMM} but is loose`);
    }
  }
});
