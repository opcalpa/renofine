/**
 * Våg 4, two reviewers: a shelf or cabinet added with fasning on came out "Befintligt". The plan's
 * palette stamped new, the wall view (which adds through shape.add) did not. Every hand-added
 * library object, wall or opening is new while fasning is on, wherever it was added; an import is
 * what is there; with fasning off nothing gets a phase.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import type { FloorMapPlan, FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const plan = (phasing: boolean) => ({ id: 'plan', name: 'Plan', viewSettings: { phasing } }) as unknown as FloorMapPlan;
const setPhasing = (phasing: boolean) =>
  useFloorMapStore.setState({ plans: [plan(phasing)], currentPlanId: 'plan', shapes: [], scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } });

/** A shelf as the wall view adds it: a library object, placed through shape.add. */
const shelf = (extra: Record<string, unknown> = {}) =>
  ({
    type: 'freehand',
    coordinates: { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'board_shelf', placedInElevation: true, ...extra },
  }) as unknown as FloorMapShape;

const phaseOf = (s: FloorMapShape | null | undefined) => (s?.metadata as { phase?: string } | undefined)?.phase;

test('with fasning on, a shelf added in the wall view is new', () => {
  setPhasing(true);
  const s = execute('shape.add', { shape: shelf() }) as FloorMapShape;
  assert.equal(phaseOf(s), 'new');
  assert.equal(phaseOf(useFloorMapStore.getState().shapes.find((x) => x.id === s.id)), 'new');
});

test('with fasning on, a shelf from the palette is new too', () => {
  setPhasing(true);
  const s = execute('object.place', { definitionId: 'board_shelf', center: { x: 50, y: 50 } }) as FloorMapShape;
  assert.equal(phaseOf(s), 'new');
});

test('with fasning on, what an import reads stays as it is', () => {
  setPhasing(true);
  const s = execute('shape.add', { shape: shelf({ importId: 'imp' }) }) as FloorMapShape;
  assert.equal(phaseOf(s), undefined);
});

test('with fasning off, nothing added gets a phase', () => {
  setPhasing(false);
  assert.equal(phaseOf(execute('shape.add', { shape: shelf() }) as FloorMapShape), undefined);
  assert.equal(phaseOf(execute('object.place', { definitionId: 'board_shelf', center: { x: 50, y: 50 } }) as FloorMapShape), undefined);
});

test('a room or a text never gets a phase', () => {
  setPhasing(true);
  const text = execute('shape.add', { shape: { type: 'text', coordinates: { x: 0, y: 0 }, text: 'a' } as unknown as FloorMapShape }) as FloorMapShape;
  assert.equal(phaseOf(text), undefined);
});
