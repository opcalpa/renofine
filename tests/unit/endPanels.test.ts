/**
 * Täcksidor (planner-cad-basics-polish): a run's free end is suggested a
 * panel; an end against a wall or a neighbour is not; the user switches an
 * end off per unit.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceEnds, endPanels, freeEnds, type PanelUnit, type PanelWall } from '@/components/floormap/elevation/endPanels';

// A north wall along y = 0 (interior face at y = 60) and a west wall at x = 0.
const walls: PanelWall[] = [
  { x1: -60, y1: 0, x2: 5000, y2: 0, thickness: 120 },
  { x1: 0, y1: -60, x2: 0, y2: 4000, thickness: 120 },
];
const unit = (id: string, left: number, extra: Partial<PanelUnit> = {}): PanelUnit => ({
  id,
  cx: 60 + left + 300,
  cy: 60 + 300,
  w: 600,
  d: 600,
  rot: 0,
  bottom: 0,
  h: 870,
  carcass: true,
  ...extra,
});

test('a run against the west wall: only its free right end gets a panel', () => {
  const run = [unit('a', 0), unit('b', 600)];
  assert.deepEqual(endPanels(run, walls), [{ id: 'b', side: 'right' }]);
});

test('a fridge beside the run closes that end; one above the worktop does not', () => {
  const fridge = unit('k', 1200, { carcass: false, h: 1850 });
  assert.deepEqual(freeEnds(unit('b', 600), [unit('b', 600), fridge], walls), ['left']);
  const wallCab = unit('w', 1200, { bottom: 1400, h: 700, d: 370 });
  assert.deepEqual(freeEnds(unit('b', 600), [unit('b', 600), wallCab], walls).sort(), ['left', 'right']);
});

test('switched off per end, and a non-carcass never gets one', () => {
  assert.deepEqual(endPanels([unit('b', 600, { off: { right: true } })], walls), [{ id: 'b', side: 'left' }]);
  assert.deepEqual(endPanels([unit('k', 600, { carcass: false })], walls), []);
});

test('a tall unit at the end of the run: its side above the base units and beside a free fridge is a choice, off until chosen', () => {
  const base = unit('b', 0);
  const tall = unit('t', 600, { h: 2200 });
  const fridge = unit('k', 1200, { carcass: false, h: 1850 });
  const run = [base, tall, fridge];
  assert.deepEqual(choiceEnds(tall, run, walls).sort(), ['left', 'right']);
  assert.deepEqual(choiceEnds(base, run, walls), [], 'the base unit is covered by the tall one beside it');
  assert.deepEqual(endPanels(run, walls), [], 'nothing drawn before it is chosen');
  const chosen = [base, { ...tall, on: { right: true } }, fridge];
  assert.deepEqual(endPanels(chosen, walls), [{ id: 't', side: 'right' }]);
  // Two tall units side by side cover each other.
  assert.deepEqual(choiceEnds(tall, [tall, unit('t2', 1200, { h: 2200 })], walls), []);
});

test('left and right are as you face the front, whichever way the unit is turned', () => {
  // On the south wall the unit faces north (turned 180°): its right is towards −x.
  const south = { ...unit('s', 0), cx: 2000, cy: 3000, rot: 180 };
  const neighbour = { ...unit('n', 0), cx: 1400, cy: 3000, rot: 180 };
  // The neighbour at lower x sits on its RIGHT, so only its left end is free.
  assert.deepEqual(freeEnds(south, [south, neighbour], []), ['left']);
});
