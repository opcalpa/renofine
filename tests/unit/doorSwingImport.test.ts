/**
 * PDF import, door swings: the planner's door opens the way the drawing's
 * arc does — hinged on the same jamb, into the same room. Until 2026-10-19
 * every imported door got the planner's default (hinge at the wall's start,
 * leaf to its left), whatever the drawing said; a blind review saw the
 * bathroom door open into the kitchen. The whole chain is checked: drawing →
 * detectPlan → toPlanWalls → the planner's door → where the plan draws its leaf.
 * Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlan } from '@/lib/vectorPlan/rooms';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';
import { doorSwing, plannerSwing } from '@/lib/vectorPlan/doorSwing';
import { doorLeaf } from '@/components/floormap/editor/geometry/openingGeometry';
import type { Segment } from '@/lib/vectorPlan/segments';

const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const dashed = (x1: number, x2: number, y: number): Segment[] => {
  const out: Segment[] = [];
  for (let x = x1; x < x2 - 100; x += 150) out.push(seg(x, y, x + 100, y));
  out.push(seg(x2 - 100, y, x2, y));
  return out;
};
/** An arc only (no leaf line), hinge (hx, hy), from the closed leaf's tip (along +x or −x) round to the open one (+y or −y). */
function arc(hx: number, hy: number, w: number, closedX: 1 | -1, openY: 1 | -1): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * (Math.PI / 2), b = ((i + 1) / 8) * (Math.PI / 2);
    out.push(seg(hx + closedX * Math.cos(a) * w, hy + openY * Math.sin(a) * w, hx + closedX * Math.cos(b) * w, hy + openY * Math.sin(b) * w));
  }
  return out;
}

/** Two rooms one above the other (wall faces y 2000/2150), a 900 door at x 1500..2400 with its threshold dashed on both faces. */
function plan(hingeX: number, closedX: 1 | -1, openY: 1 | -1): Segment[] {
  const hingeY = openY === 1 ? 2150 : 2000;
  return [
    seg(0, 0, 4300, 0), seg(4300, 0, 4300, 4300), seg(4300, 4300, 0, 4300), seg(0, 4300, 0, 0),
    seg(150, 150, 4150, 150), seg(4150, 150, 4150, 4150), seg(4150, 4150, 150, 4150), seg(150, 4150, 150, 150),
    seg(150, 2000, 1500, 2000), seg(2400, 2000, 4150, 2000), seg(150, 2150, 1500, 2150), seg(2400, 2150, 4150, 2150),
    seg(1500, 2000, 1500, 2150), seg(2400, 2000, 2400, 2150),
    ...dashed(1500, 2400, 2000), ...dashed(1500, 2400, 2150),
    ...arc(hingeX, hingeY, 900, closedX, openY),
  ];
}

function plannedLeaf(segments: Segment[]) {
  const p = detectPlan(segments, [], 1, { width: 20000, height: 20000 });
  const plan = toPlanWalls(p.walls, p.doors, p.passages, p.rooms.map((r) => r.points), p.fixtures, p.bodies);
  const door = plan.openings.find((o) => o.kind === 'door');
  assert.ok(door, `a door: ${JSON.stringify(plan.openings)}`);
  const swing = plannerSwing(door);
  assert.ok(swing, 'the swing is read off the drawing');
  const w = plan.walls[door.wallIndex];
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  const u = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L };
  const c = { x: w.x1 + u.x * L * door.t, y: w.y1 + u.y * L * door.t };
  const h = door.widthMm / 2;
  const frame = { a: { x: w.x1, y: w.y1 }, b: { x: w.x2, y: w.y2 }, length: L, u, n: { x: -u.y, y: u.x }, halfThickness: w.thicknessMm / 2 };
  return doorLeaf({ edgeStart: { x: c.x - u.x * h, y: c.y - u.y * h }, edgeEnd: { x: c.x + u.x * h, y: c.y + u.y * h }, widthWorld: door.widthMm, frame }, swing.openingDirection, swing.swingSide);
}

for (const [hingeX, closedX, openY, label] of [
  [1500, 1, 1, 'hinged left, into the room below'],
  [2400, -1, 1, 'hinged right, into the room below'],
  [1500, 1, -1, 'hinged left, into the room above'],
  [2400, -1, -1, 'hinged right, into the room above'],
] as const) {
  test(`the planner's door opens as drawn: ${label}`, () => {
    const { hinge, leafEnd } = plannedLeaf(plan(hingeX, closedX, openY));
    assert.ok(Math.abs(hinge.x - hingeX) < 120, `hinge at x ${Math.round(hinge.x)}, drawn ${hingeX}`);
    assert.equal(Math.sign(leafEnd.y - hinge.y), openY, `leaf opens ${leafEnd.y > hinge.y ? 'down' : 'up'}`);
  });
}

test('doorSwing: the open leaf stands square to the threshold, on the side the arc is drawn', () => {
  const ink = arc(0, 0, 900, 1, -1).flatMap((s) => [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]);
  const s = doorSwing({ x: 0, y: 0 }, { x: 900, y: 0 }, ink);
  assert.deepEqual(s && { hinge: s.hinge, leaf: { x: Math.round(s.leaf.x), y: Math.round(s.leaf.y) } }, { hinge: { x: 0, y: 0 }, leaf: { x: 0, y: -900 } });
  assert.equal(doorSwing({ x: 0, y: 0 }, { x: 900, y: 0 }, []), null, 'no arc, no swing');
});

test('the arc of a door drawn with its own side spans the quarter between closed and open leaf', () => {
  const frame = { a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, length: 1000, u: { x: 1, y: 0 }, n: { x: 0, y: 1 }, halfThickness: 50 };
  const place = { edgeStart: { x: 0, y: 0 }, edgeEnd: { x: 900, y: 0 }, widthWorld: 900, frame };
  // Hinge at the start, leaf to the wall's right (−n, up on screen): the arc runs from up (−90°) clockwise to along the wall (0°).
  assert.equal(doorLeaf(place, 'left', 'right').arcRotationDeg, -90);
  assert.equal(doorLeaf(place, 'left', 'left').arcRotationDeg, 0);
  assert.deepEqual(doorLeaf(place, 'right').leafEnd, { x: 900, y: -900 }, 'without a reading, the planner default');
});
