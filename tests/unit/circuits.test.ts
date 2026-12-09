/**
 * Elcentralens grupper (BACKLOG electrical-panel-circuits-2026-12-07): the panel keeps its groups and what each
 * feeds; a socket is on at most one group, assigning moves it, a second click takes it off, and a deleted socket
 * drops out. Only powered things can be fed, and "utan grupp" is asked only once a panel exists.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import {
  addCircuit, allCircuits, assignToCircuit, circuitLine, circuitOf, circuitsOf, fedBy, isPowered, unassigned, updateCircuit,
} from '@/components/floormap/editor/objects/circuits';

const obj = (id: string, defId: string, metadata: Record<string, unknown> = {}): FloorMapShape =>
  ({ id, type: 'symbol', planId: 'p', coordinates: { x: 0, y: 0 }, metadata: { isUnifiedObject: true, unifiedObjectId: defId, ...metadata } }) as unknown as FloorMapShape;

const apply = (shapes: FloorMapShape[], changes: Array<{ id: string; metadata: FloorMapShape['metadata'] }>) =>
  shapes.map((s) => {
    const c = changes.find((x) => x.id === s.id);
    return c ? { ...s, metadata: c.metadata } : s;
  });

function plan() {
  let panel = obj('ec', 'electrical_panel');
  panel = { ...panel, metadata: addCircuit(panel, 'g1') };
  panel = { ...panel, metadata: addCircuit(panel, 'g2') };
  panel = { ...panel, metadata: updateCircuit(panel, 'g2', { label: 'Kök, uttag', amps: 16 }) };
  return [panel, obj('u1', 'double_outlet'), obj('u2', 'double_outlet'), obj('l1', 'ceiling_lamp'), obj('dm', 'dishwasher'), obj('sofa', 'sofa_3')];
}

test('new groups are numbered after the highest, 10 A with jordfel', () => {
  const [panel] = plan();
  const list = circuitsOf(panel);
  assert.deepEqual(list.map((c) => [c.nr, c.amps, c.rcd]), [['1', 10, true], ['2', 16, true]]);
  assert.equal(circuitLine(list[1]), '2 · Kök, uttag · 16 A');
});

test('assigning puts a thing on one group; another group moves it; the same group again takes it off', () => {
  let shapes = plan();
  shapes = apply(shapes, assignToCircuit(shapes, 'u1', { panelId: 'ec', circuitId: 'g2' }));
  assert.equal(circuitOf(shapes[1], shapes)?.circuit.nr, '2');
  shapes = apply(shapes, assignToCircuit(shapes, 'u1', { panelId: 'ec', circuitId: 'g1' }));
  assert.equal(circuitOf(shapes[1], shapes)?.circuit.nr, '1');
  assert.deepEqual(allCircuits(shapes).map((r) => r.circuit.feeds), [['u1'], []]);
  shapes = apply(shapes, assignToCircuit(shapes, 'u1', { panelId: 'ec', circuitId: 'g1' }));
  assert.equal(circuitOf(shapes[1], shapes), null);
});

test('a group across two panels: a thing leaves the other panel', () => {
  let shapes = plan();
  let second = obj('ec2', 'electrical_panel');
  second = { ...second, metadata: addCircuit(second, 'h1') };
  shapes = [...shapes, second];
  shapes = apply(shapes, assignToCircuit(shapes, 'l1', { panelId: 'ec', circuitId: 'g1' }));
  shapes = apply(shapes, assignToCircuit(shapes, 'l1', { panelId: 'ec2', circuitId: 'h1' }));
  assert.equal(circuitOf(shapes.find((s) => s.id === 'l1')!, shapes)?.panel.id, 'ec2');
  assert.equal(allCircuits(shapes).filter((r) => r.circuit.feeds.includes('l1')).length, 1);
});

test('only sockets, lights and appliances are fed; a deleted socket drops out; utan grupp needs a panel', () => {
  let shapes = plan();
  assert.equal(isPowered(shapes[0]), false, 'the panel itself');
  assert.equal(isPowered(shapes[4]), true, 'dishwasher');
  assert.equal(isPowered(shapes[5]), false, 'sofa');
  shapes = apply(shapes, assignToCircuit(shapes, 'u2', { panelId: 'ec', circuitId: 'g2' }));
  assert.deepEqual(unassigned(shapes).map((s) => s.id), ['u1', 'l1', 'dm']);
  const without = shapes.filter((s) => s.id !== 'u2');
  assert.deepEqual(fedBy(circuitsOf(without[0])[1], without), []);
  assert.deepEqual(unassigned(shapes.slice(1)), [], 'no panel, nothing is missing yet');
});

test('a group deleted while in hand takes nothing: the thing keeps the group it has (kodgranskning 9 dec)', () => {
  let shapes = plan();
  shapes = apply(shapes, assignToCircuit(shapes, 'u1', { panelId: 'ec', circuitId: 'g1' }));
  assert.deepEqual(assignToCircuit(shapes, 'u1', { panelId: 'ec', circuitId: 'gone' }), []);
  assert.equal(circuitOf(shapes[1], shapes)?.circuit.nr, '1');
});
