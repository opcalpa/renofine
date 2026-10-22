/**
 * elevation-import-choose-wall: a wall view offers up to three walls, the
 * sheet's own room word weighs in, and a view too far from every wall is asked
 * about instead of suggested.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentForWall, sheetRoomType, wallsForViews, ASK_OFF } from '@/components/floormap/elevation/sheetWalls';
import type { FloorMapShape } from '@/components/floormap/types';

const PX = 0.1; // world units per mm
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1: x1 * PX, y1: y1 * PX, x2: x2 * PX, y2: y2 * PX }, thicknessMM: 100 }) as FloorMapShape;
const room = (id: string, name: string, x: number, y: number, w: number, h: number): FloorMapShape =>
  ({ id, type: 'room', name, coordinates: { points: [{ x: x * PX, y: y * PX }, { x: (x + w) * PX, y: y * PX }, { x: (x + w) * PX, y: (y + h) * PX }, { x: x * PX, y: (y + h) * PX }] } }) as FloorMapShape;
/** A closed box of walls round a room. */
const boxed = (name: string, x: number, y: number, w: number, h: number): FloorMapShape[] => [
  room(name, name, x, y, w, h),
  wall(`${name}-n`, x, y, x + w, y),
  wall(`${name}-e`, x + w, y, x + w, y + h),
  wall(`${name}-s`, x + w, y + h, x, y + h),
  wall(`${name}-w`, x, y + h, x, y),
];

// Two rooms with a 4 000 mm wall each: the living room and the kitchen.
const plan = [...boxed('Vardagsrum', 0, 0, 4000, 5000), ...boxed('Kök', 6000, 0, 4000, 3000)];

test('the file name says which room: "vaggvy-kok.pdf" is a kitchen, typed without ö', () => {
  assert.equal(sheetRoomType('vaggvy-kok.pdf'), 'kitchen');
  assert.equal(sheetRoomType('Badrum vy A.pdf'), 'bathroom');
  assert.equal(sheetRoomType('Furusundsgatan 14-Layout.pdf'), null);
});

test('two walls as wide as the view: the kitchen named by the sheet comes first, and there are alternatives', () => {
  const [view] = wallsForViews([4000], plan, null, PX, 'kitchen');
  assert.equal(view.candidates[0].roomName, 'Kök');
  assert.ok(view.candidates[0].named);
  assert.ok(view.candidates.length >= 2 && view.candidates.length <= 3);
  assert.ok(view.suggest);
});

test('without a room word the narrowest miss wins, and the kitchen is still offered', () => {
  const [view] = wallsForViews([3950], plan, null, PX);
  assert.ok(view.candidates.some((c) => c.roomName === 'Kök'));
});

test('more than 15 % off every wall: asked, not suggested', () => {
  const [view] = wallsForViews([1500], plan, null, PX, 'kitchen');
  assert.ok(view.candidates[0].off > ASK_OFF);
  assert.equal(view.suggest, false);
});

test('a plan without walled rooms gives nothing to choose', () => {
  assert.deepEqual(wallsForViews([4000], [], null, PX), [{ candidates: [], suggest: false }]);
});

test('Öppna väggen opens the page the view was matched to, not the first page its wall backs', () => {
  // Jossi's bathroom (blind review 21 okt): one long wall backs an 840 mm page by the niche and the 2 700 mm page.
  const seg = (x0: number, x1: number, walls: string[]) => ({ walls: walls.map((id) => ({ id })), edge: { start: { x: x0, y: 0 }, end: { x: x1, y: 0 } } });
  const segments = [seg(0, 84, ['long']), seg(100, 370, ['long', 'stub']), seg(0, 50, ['other'])];
  assert.equal(segmentForWall(segments, 'long', { x: 235, y: 0 }), 1);
  assert.equal(segmentForWall(segments, 'long'), 0);
  assert.equal(segmentForWall(segments, 'other', { x: 235, y: 0 }), 2);
  assert.equal(segmentForWall(segments, 'none', { x: 0, y: 0 }), -1);
  // The fit carries the middle of its page, where the wall view looks for it.
  const [view] = wallsForViews([4000], plan, null, PX, 'kitchen');
  const best = view.candidates[0];
  assert.ok(Math.abs(best.at.x - 8000 * PX) < 1e-6 || Math.abs(best.at.y - 1500 * PX) < 1e-6, JSON.stringify(best.at));
});
