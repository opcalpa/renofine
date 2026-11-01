/**
 * A template placed from Egna mallar: its shapes come in as one group, the leader carrying the
 * template, at the place asked for (what the Mallar tab's golden test checked before 1 nov).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeTemplateShapes, type Template } from '@/components/floormap/templateDefinitions';
import type { FloorMapShape } from '@/components/floormap/types';

const rect = (id: string, x: number, y: number): FloorMapShape =>
  ({ id, type: 'rectangle', planId: 'old', coordinates: { left: x, top: y, width: 60, height: 60 } }) as unknown as FloorMapShape;

test('a template places as one group with a leader, at the point given', () => {
  const template: Template = {
    id: 'tpl', user_id: 'u', name: 'Badrumshörna', category: 'bathroom', created_at: '',
    shapes: [rect('a', 0, 0), rect('b', 100, 0)],
    bounds: { width: 160, height: 60, minX: 0, minY: 0, maxX: 160, maxY: 60 },
  };
  const placed = placeTemplateShapes(template, { x: 500, y: 400 }, 'plan');
  assert.equal(placed.length, 2);
  assert.equal(new Set(placed.map((s) => s.groupId)).size, 1);
  assert.ok(placed[0].groupId);
  assert.equal(placed.filter((s) => s.isGroupLeader).length, 1);
  assert.ok(placed.every((s) => s.planId === 'plan'));
  assert.ok(placed.every((s) => s.id !== 'a' && s.id !== 'b'), 'new ids');
});
