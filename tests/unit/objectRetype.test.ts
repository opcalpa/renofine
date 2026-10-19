/**
 * planner-cad-basics-polish: an electrical point changes within its family
 * (a socket into a double socket, a switch into a dimmer), never across.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retypeChoices, retypeUpdates } from '@/components/floormap/editor/objects/objectRetype';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import type { FloorMapShape } from '@/components/floormap/types';

const obj = (id: string, extra: Record<string, unknown> = {}): FloorMapShape =>
  ({ id: 'o', type: 'symbol', coordinates: { x: 0, y: 0, width: 10, height: 10 }, metadata: { isUnifiedObject: true, unifiedObjectId: id, ...extra } }) as unknown as FloorMapShape;

test('a socket can become a double or USB socket, not a lamp or a switch', () => {
  const [g] = retypeChoices(obj('single_outlet'));
  assert.equal(g.group, 'electrical');
  const ids = g.defs.map((d) => d.id);
  assert.ok(ids.includes('double_outlet') && ids.includes('usb_outlet'));
  assert.ok(!ids.includes('ceiling_lamp') && !ids.includes('light_switch'));
});

test('a switch can become a dimmer; a ceiling lamp a downlight', () => {
  assert.deepEqual(retypeChoices(obj('light_switch'))[0].defs.map((d) => d.id).sort(), ['dimmer_switch', 'light_switch']);
  assert.ok(retypeChoices(obj('ceiling_lamp'))[0].defs.some((d) => d.id === 'downlight'));
});

test('an electrical point takes the new type’s own size', () => {
  const next = getUnifiedObjectById('double_outlet')!;
  const updates = retypeUpdates(obj('single_outlet', { customWidthMM: 80, customDepthMM: 45 }), next);
  assert.equal(updates?.metadata?.unifiedObjectId, 'double_outlet');
  assert.equal(updates?.metadata?.customWidthMM, undefined);
});

test('kitchen and bath objects still offer kitchen and plumbing', () => {
  assert.deepEqual(retypeChoices(obj('base_cabinet')).map((g) => g.group), ['kitchen', 'plumbing']);
});
