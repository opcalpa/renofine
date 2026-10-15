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

// Room below y = 0, facade 300 mm thick at y = 0…300 (centre 150), balcony above it with a 100 mm edge.
const room = [{ x: 0, y: 300 }, { x: 6000, y: 300 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }];
const balcony = [{ x: 500, y: -1500 }, { x: 4500, y: -1500 }, { x: 4500, y: 0 }, { x: 500, y: 0 }];
const wall = (x1: number, y1: number, x2: number, y2: number, t: number) => ({ x1, y1, x2, y2, thicknessMm: t });
const house = [
  wall(0, 150, 6000, 150, 300),
  wall(0, 4150, 6000, 4150, 300),
  wall(-150, 0, -150, 4300, 300),
  wall(6150, 0, 6150, 4300, 300),
  // The balcony's edge: three thin walls out from the facade.
  wall(450, 0, 450, -1550, 100),
  wall(450, -1550, 4550, -1550, 100),
  wall(4550, -1550, 4550, 0, 100),
];

test('glass toward a balcony is never guessed to be its door: the panes stay windows and the balcony is counted as without door', () => {
  // Carl 2026-10-15, rev E: the widest glass was Rum 1's window; the door is in Rum 2, drawn without glass.
  const strips = [
    ...house,
    { ...wall(1000, 150, 2400, 150, 300), glazed: true },
    { ...wall(3200, 150, 4100, 150, 300), glazed: true },
  ];
  const { openings, balconiesWithoutDoor } = toPlanWalls(strips as never, [], [], [room, balcony], [], [], undefined, [balcony]);
  const kinds = openings.map((o) => `${o.kind} ${Math.round(o.widthMm)}`).sort();
  assert.ok(!kinds.some((k) => k.startsWith('balcony_door')), kinds.join(', '));
  assert.ok(kinds.includes('window 1400') && kinds.includes('window 900'), kinds.join(', '));
  assert.equal(balconiesWithoutDoor, 1);
});

test('an opening without glass toward the balcony is its door', () => {
  const strips = [wall(0, 150, 1000, 150, 300), wall(2000, 150, 6000, 150, 300), ...house.slice(1)];
  const gap = { x1: 1000, y1: 150, x2: 2000, y2: 150 };
  const { openings, balconiesWithoutDoor } = toPlanWalls(strips as never, [], [gap], [room, balcony], [], [], undefined, [balcony]);
  assert.ok(openings.some((o) => o.kind === 'balcony_door' && Math.round(o.widthMm) === 1000), JSON.stringify(openings));
  assert.equal(balconiesWithoutDoor, 0);
});

// Rev E's sawtooth corner: the balcony on the left, the room bulging out
// beside it, and between them a single 100 mm line from the facade pier up
// to the bulge's outer wall — the glass door seen from above, no leaf.
const sawRoom = [{ x: 0, y: 300 }, { x: 2000, y: 300 }, { x: 2000, y: -1000 }, { x: 3500, y: -1000 }, { x: 3500, y: 300 }, { x: 6000, y: 300 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }];
// The balcony floor meets the facade's outer face (else the facade grows to it and reads thick).
const sawBalcony = (facadeMm: number) => [{ x: 400, y: -1500 }, { x: 2000, y: -1500 }, { x: 2000, y: 300 - facadeMm }, { x: 400, y: 300 - facadeMm }];
// Walls sit face to the floor, whatever their thickness, so none grows to it.
const sawHouse = (facadeMm: number, lineMm: number) => {
  const h = facadeMm / 2;
  return [
    wall(0, 300 - h, 2000, 300 - h, facadeMm),
    wall(3500, 300 - h, 6000, 300 - h, facadeMm),
    wall(2000, -1000 - h, 3500, -1000 - h, facadeMm),
    wall(3500 + h, -1000 - facadeMm, 3500 + h, 300, facadeMm),
    wall(0, 4000 + h, 6000, 4000 + h, facadeMm),
    wall(-h, 0, -h, 4000 + facadeMm, facadeMm),
    wall(6000 + h, 0, 6000 + h, 4000 + facadeMm, facadeMm),
    wall(2000, -1000, 2000, 300 - facadeMm, lineMm),
    wall(350, 300 - facadeMm, 350, -1550, 100),
    wall(350, -1550, 2050, -1550, 100),
    wall(2050, -1550, 2050, -1000, 100),
  ];
};

test('a thin line between the balcony and a room, where the facade is thick, is the balcony door drawn as glass', () => {
  const { openings, balconiesWithoutDoor } = toPlanWalls(sawHouse(300, 100) as never, [], [], [sawRoom, sawBalcony(300)], [], [], undefined, [sawBalcony(300)]);
  const door = openings.find((o) => o.kind === 'balcony_door');
  assert.ok(door, JSON.stringify(openings));
  // The line is welded to the wall centrelines either end, as in rev E (1 081 for a ~1 000 door).
  assert.ok(door.widthMm >= 1000 && door.widthMm <= 1350, String(door.widthMm));
  assert.equal(balconiesWithoutDoor, 0);
});

test('a sketch whose walls are all thin gets no guessed balcony door', () => {
  const { openings, balconiesWithoutDoor } = toPlanWalls(sawHouse(100, 100) as never, [], [], [sawRoom, sawBalcony(100)], [], [], undefined, [sawBalcony(100)]);
  assert.ok(!openings.some((o) => o.kind === 'balcony_door'), JSON.stringify(openings));
  assert.equal(balconiesWithoutDoor, 1);
});

test("the balcony's outer edge is railing; the facade between room and balcony stays a wall", () => {
  const { walls, railings } = toPlanWalls(house as never, [], [], [room, balcony], [], [], undefined, [balcony]);
  const railingWalls = railings.map((i) => walls[i]);
  assert.equal(railingWalls.length, 3, JSON.stringify(railingWalls));
  assert.ok(railingWalls.every((w) => Math.min(w.y1, w.y2) < -100), 'all on the balcony side');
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
