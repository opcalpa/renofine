import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regroupCopies } from '../../src/components/floormap/editor/core/regroupCopies';
import type { FloorMapShape } from '../../src/components/floormap/types';

const piece = (id: string, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'rectangle', coordinates: { points: [] }, ...extra }) as unknown as FloorMapShape;

test('a copied furniture is its own furniture, never part of the original', () => {
  const copies = [
    piece('a', { groupId: 'g', isGroupLeader: true, templateInfo: { templateId: 'g', templateName: 'Sängskåp' } as FloorMapShape['templateInfo'] }),
    piece('b', { groupId: 'g', isGroupLeader: false }),
    piece('c', { groupId: 'g', isGroupLeader: false }),
  ];
  regroupCopies(copies);
  const ids = new Set(copies.map((c) => c.groupId));
  assert.equal(ids.size, 1);
  assert.notEqual(copies[0].groupId, 'g');
  assert.equal(copies[0].isGroupLeader, true);
  assert.equal(copies[0].templateInfo?.templateId, copies[0].groupId);
  assert.equal(copies[0].templateInfo?.templateName, 'Sängskåp');
});

test('two furnitures copied together stay two', () => {
  const copies = [piece('a', { groupId: 'g1' }), piece('b', { groupId: 'g1' }), piece('c', { groupId: 'g2' }), piece('d', { groupId: 'g2' })];
  regroupCopies(copies);
  assert.equal(copies[0].groupId, copies[1].groupId);
  assert.equal(copies[2].groupId, copies[3].groupId);
  assert.notEqual(copies[0].groupId, copies[2].groupId);
  assert.ok(!['g1', 'g2'].includes(copies[0].groupId!));
});

test('one piece copied out of a furniture is a loose piece', () => {
  const copies = [piece('a', { groupId: 'g', isGroupLeader: true, templateInfo: { templateId: 'g', templateName: 'X' } as FloorMapShape['templateInfo'] })];
  regroupCopies(copies);
  assert.equal(copies[0].groupId, undefined);
  assert.equal(copies[0].isGroupLeader, undefined);
  assert.equal(copies[0].templateInfo, undefined);
});
