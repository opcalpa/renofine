/**
 * Which switch turns on which light: the switch holds the list, a light finds
 * its switches by looking, a deleted light drops out, and what is left alone
 * is what El & tak marks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { controlledLights, controllingSwitches, switchLinks, toggleControl } from '@/components/floormap/editor/objects/switchLinks';

const obj = (id: string, def: string, metadata: Record<string, unknown> = {}) =>
  ({ id, type: 'symbol', coordinates: {}, metadata: { isUnifiedObject: true, unifiedObjectId: def, ...metadata } }) as unknown as FloorMapShape;

test('linking toggles: a second click unlinks', () => {
  const sw = obj('sw', 'light_switch');
  const once = { ...sw, metadata: toggleControl(sw, 'lamp') };
  assert.deepEqual(once.metadata?.controls, ['lamp']);
  assert.deepEqual(toggleControl(once, 'lamp')?.controls, []);
});

test('a light knows its switches; a deleted light drops out', () => {
  const lamp = obj('lamp', 'ceiling_lamp');
  const sw1 = obj('sw1', 'light_switch', { controls: ['lamp', 'gone'] });
  const sw2 = obj('sw2', 'dimmer_switch', { controls: ['lamp'] });
  const shapes = [lamp, sw1, sw2];
  assert.deepEqual(controlledLights(sw1, shapes).map((s) => s.id), ['lamp']);
  assert.deepEqual(controllingSwitches(lamp, shapes).map((s) => s.id), ['sw1', 'sw2']);
});

test('only lights can be controlled, and lone lights and switches are listed', () => {
  const outlet = obj('out', 'double_outlet');
  const lamp = obj('lamp', 'downlight');
  const lone = obj('wall', 'wall_lamp');
  const sw = obj('sw', 'light_switch', { controls: ['out', 'lamp'] });
  const idle = obj('idle', 'light_switch');
  const r = switchLinks([outlet, lamp, lone, sw, idle]);
  assert.deepEqual(r.links, [{ switchId: 'sw', lightId: 'lamp' }]);
  assert.deepEqual(r.loneLights, ['wall']);
  assert.deepEqual(r.loneSwitches, ['idle']);
});
