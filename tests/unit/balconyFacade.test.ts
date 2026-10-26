/**
 * The hole by the balcony (Treor, 26 okt): a broker's picture draws the balcony
 * door as one thin line in the facade, the pier beside it hollow. The living
 * room grew up to the balcony along the door and into half the pier; the other
 * half was nobody's, so the plan showed a white step and no balcony door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balconyFacades } from '@/lib/vectorPlan/balconyFacade';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';

// Balcony 0…1500 × 0…1800; the living room east of it touches the balcony along
// y 0…1300 (the door line and the pier's top half) and stands 160 mm off below.
const balcony = [{ x: 0, y: 0 }, { x: 1500, y: 0 }, { x: 1500, y: 1800 }, { x: 0, y: 1800 }];
const living = [
  { x: 1500, y: -3000 }, { x: 6000, y: -3000 }, { x: 6000, y: 1800 }, { x: 1660, y: 1800 },
  { x: 1660, y: 1300 }, { x: 1500, y: 1300 },
];
// The picture: the balcony's own line at x = 1500 all along, the pier's room face at x = 1660 from y = 800 down.
const drawn = (p: { x: number; y: number }, _along?: { x: number; y: number }, reachMm = 120) =>
  Math.abs(p.x - 1500) <= reachMm || (p.y >= 800 && p.y <= 1800 && Math.abs(p.x - 1660) <= reachMm);

test('the edge between a balcony and the home is one facade wall, as thick as its pier', () => {
  const { walls } = balconyFacades([balcony], [living], drawn);
  assert.equal(walls.length, 1, JSON.stringify(walls));
  const [w] = walls;
  assert.equal(w.thicknessMm, 160);
  assert.ok(Math.abs(w.x1 - 1580) < 1 && Math.abs(w.x2 - 1580) < 1, 'its balcony face on the balcony edge');
  assert.ok(Math.min(w.y1, w.y2) <= 1 && Math.max(w.y1, w.y2) >= 1799, 'along the whole shared edge');
});

test('the stretch where only the glass line is drawn is the balcony door, not the pier', () => {
  const { doors } = balconyFacades([balcony], [living], drawn);
  assert.equal(doors.length, 1);
  const [d] = doors;
  // From past the corner (the neighbouring facade's 160 mm) to where the pier's room face begins.
  assert.ok(Math.abs(Math.min(d.y1, d.y2) - 160) <= 1 && Math.abs(Math.max(d.y1, d.y2) - 800) <= 100, JSON.stringify(d));
});

test('in the plan: no white between balcony and room, and the balcony has its door', () => {
  const { walls, openings, balconiesWithoutDoor } = toPlanWalls([], [], [], [living, balcony], [], [], 300, [balcony], drawn);
  assert.equal(balconiesWithoutDoor, 0);
  const door = openings.find((o) => o.kind === 'balcony_door');
  assert.ok(door, JSON.stringify(openings));
  // Every point of the pier (1500…1660 × 1300…1800) lies inside some wall's band.
  const inWall = (x: number, y: number) => walls.some((w) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    const t = (x - w.x1) * ux + (y - w.y1) * uy, d = Math.abs((x - w.x1) * -uy + (y - w.y1) * ux);
    return t >= -1 && t <= L + 1 && d <= w.thicknessMm / 2 + 1;
  });
  for (let y = 1320; y < 1800; y += 40) for (let x = 1510; x < 1660; x += 30) assert.ok(inWall(x, y), `white at ${x},${y}`);
});

test('a vector plan (no picture to ask) keeps its own balcony rules', () => {
  const { openings } = toPlanWalls([], [], [], [living, balcony], [], [], 300, [balcony]);
  assert.ok(!openings.some((o) => o.kind === 'balcony_door'));
});

test('a balcony that grew into the cut pier still gets its facade on the drawn line', () => {
  // The app decodes Treor smaller: the pier's column went to the balcony, which now ends at the room (x = 1660).
  const grown = [{ x: 0, y: 0 }, { x: 1660, y: 0 }, { x: 1660, y: 1800 }, { x: 0, y: 1800 }];
  const room = [{ x: 1660, y: -3000 }, { x: 6000, y: -3000 }, { x: 6000, y: 1800 }, { x: 1660, y: 1800 }];
  const { walls, doors } = balconyFacades([grown], [room], drawn);
  assert.equal(walls.length, 1);
  const [w] = walls;
  assert.ok(Math.abs(w.x1 - w.thicknessMm / 2 - 1500) <= 30, `balcony face on the line at 1500: ${JSON.stringify(w)}`);
  assert.ok(w.x1 + w.thicknessMm / 2 >= 1650, 'room face at the room');
  assert.equal(doors.length, 1);
});
