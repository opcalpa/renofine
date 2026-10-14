/**
 * Rev E (2026-10-15): the balcony door is drawn as glass in the facade, no
 * swing, so the import made it a window — then dropped it, once balconies
 * became rooms and the facade no longer "faced out". And a sliver of floor
 * inside the facade's outer band got a wall of its own across the door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openRegion } from '@/lib/vectorPlan/roomRaster';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';
import { outlineWalls } from '@/lib/vectorPlan/outlineWalls';

test('a strip narrower than the opening square is cut off a room; the room itself stays whole', () => {
  // 20 mm cells: a 2 × 1.4 m room and an 80 mm strip along 1 m of wall.
  const w = 120, h = 90;
  const labels = new Int32Array(w * h);
  for (let y = 10; y < 80; y++) for (let x = 5; x < 105; x++) labels[y * w + x] = 2; // the room
  for (let y = 5; y < 9; y++) for (let x = 55; x < 105; x++) labels[y * w + x] = 2; // a 4-cell strip…
  for (let y = 5; y < 10; y++) for (let x = 101; x < 105; x++) labels[y * w + x] = 2; // …joined at one end
  const before = labels.filter((l) => l === 2).length;
  openRegion(labels, w, h, 2, 3);
  const after = labels.filter((l) => l === 2).length;
  assert.equal(labels[6 * w + 70], 0, 'the strip is gone');
  assert.equal(labels[20 * w + 20], 2, 'the room is not');
  assert.equal(after, 70 * 100, `kept the room: ${before} → ${after}`);
});

test('a strip that holds two parts of a room together stays', () => {
  const w = 60, h = 30;
  const labels = new Int32Array(w * h);
  for (let y = 5; y < 25; y++) for (let x = 2; x < 22; x++) labels[y * w + x] = 2;
  for (let y = 5; y < 25; y++) for (let x = 38; x < 58; x++) labels[y * w + x] = 2;
  for (let y = 14; y < 17; y++) for (let x = 22; x < 38; x++) labels[y * w + x] = 2;
  const before = labels.filter((l) => l === 2).length;
  openRegion(labels, w, h, 2, 3);
  assert.equal(labels.filter((l) => l === 2).length, before);
});

test('glass in the facade between a room and its balcony is the balcony door; a second pane stays a window', () => {
  // Room below y = 0, facade 300 mm thick at y = 0…300 (centre 150), balcony above it.
  const room = [{ x: 0, y: 300 }, { x: 6000, y: 300 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }];
  const balcony = [{ x: 500, y: -1500 }, { x: 4500, y: -1500 }, { x: 4500, y: 0 }, { x: 500, y: 0 }];
  const wall = (x1: number, y1: number, x2: number, y2: number, t: number) => ({ x1, y1, x2, y2, thicknessMm: t });
  const strips = [
    wall(0, 150, 6000, 150, 300),
    wall(0, 4150, 6000, 4150, 300),
    wall(-150, 0, -150, 4300, 300),
    wall(6150, 0, 6150, 4300, 300),
    // Two glazed panes in the facade: 1 400 mm toward the balcony, 900 mm too.
    { ...wall(1000, 150, 2400, 150, 300), glazed: true },
    { ...wall(3200, 150, 4100, 150, 300), glazed: true },
  ];
  const { openings } = toPlanWalls(strips as never, [], [], [room, balcony], [], [], undefined, [balcony]);
  const kinds = openings.map((o) => `${o.kind} ${Math.round(o.widthMm)}`).sort();
  assert.ok(kinds.includes('balcony_door 1400'), kinds.join(', '));
  assert.ok(kinds.includes('window 900'), kinds.join(', '));
});

test('a wall standing a little outside the floor grows to it instead of getting a thin wall in front', () => {
  // Floor edge at y = 0; the found facade's near face 180 mm beyond it.
  const room = [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: -3000 }, { x: 0, y: -3000 }];
  const facade = { x1: 0, y1: 330, x2: 3000, y2: 330, thicknessMm: 300 };
  const added = outlineWalls([facade], [room], []);
  assert.ok(!added.some((w) => Math.abs(w.y1 - w.y2) < 1 && w.y1 > 0 && w.y1 < 200), `no wall in front: ${JSON.stringify(added)}`);
  assert.equal(Math.round(facade.thicknessMm), 480);
  assert.equal(Math.round(facade.y1 - facade.thicknessMm / 2), 0);
});
