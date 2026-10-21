/**
 * Where a stair lands (blind review 19 okt: the stair was laid across the hall,
 * through its walls). A stair runs along the room's long side, and it is moved
 * in so it lies inside the room where it can; when it still passes through a
 * wall, its row says so.
 *
 * World units in, world units out; the stair's run is its own y (depth), so it
 * is turned to put that along the room's longest side. Pure: no store, no React.
 */

type Pt = { x: number; y: number };

/** The room's longest side, as an angle in degrees. */
function longSideDeg(room: Pt[]): number {
  let best = { len: -1, deg: 0 };
  for (let i = 0; i < room.length; i++) {
    const a = room[i], b = room[(i + 1) % room.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > best.len) best = { len, deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  }
  return best.deg;
}

const norm = (deg: number) => {
  const r = ((deg % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
};

/**
 * The stair's rotation and centre in this room: its run along the long side, the one of the two
 * ways that is nearest `prefer` (the nearest wall's turn, so it stands square), moved in from
 * the walls so it fits; centred across a room it is longer than.
 */
export function stairPlacementIn(room: Pt[], at: Pt, size: { w: number; d: number }, prefer = 0): { center: Pt; rotation: number } {
  const along = longSideDeg(room);
  const options = [norm(along + 90), norm(along - 90)];
  const diff = (r: number) => Math.abs(norm(r - prefer));
  const rotation = diff(options[0]) <= diff(options[1]) ? options[0] : options[1];
  // The room's own frame: u along its long side, v across it.
  const rad = (along * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) }, v = { x: -Math.sin(rad), y: Math.cos(rad) };
  const pu = room.map((p) => p.x * u.x + p.y * u.y), pv = room.map((p) => p.x * v.x + p.y * v.y);
  // The run (d) lies along u, the width (w) across it.
  const fit = (value: number, lo: number, hi: number, half: number) => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, value)));
  const cu = fit(at.x * u.x + at.y * u.y, Math.min(...pu), Math.max(...pu), size.d / 2);
  const cv = fit(at.x * v.x + at.y * v.y, Math.min(...pv), Math.max(...pv), size.w / 2);
  return { center: { x: cu * u.x + cv * v.x, y: cu * u.y + cv * v.y }, rotation };
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const cross = (o: Pt, p: Pt, q: Pt) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** The stair's footprint corners in the world, from its centre, rotation and size. */
export function footprintCorners(center: Pt, rotationDeg: number, size: { w: number; d: number }): Pt[] {
  const r = (rotationDeg * Math.PI) / 180;
  const ax = { x: Math.cos(r), y: Math.sin(r) }, ay = { x: -Math.sin(r), y: Math.cos(r) };
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
    x: center.x + (ax.x * size.w * sx + ay.x * size.d * sy) / 2,
    y: center.y + (ax.y * size.w * sx + ay.y * size.d * sy) / 2,
  }));
}

/** Whether a wall's centre line runs through the footprint: the stair passes through that wall. */
export function crossesAWall(corners: Pt[], walls: { x1: number; y1: number; x2: number; y2: number }[]): boolean {
  return walls.some((w) => {
    const a = { x: w.x1, y: w.y1 }, b = { x: w.x2, y: w.y2 };
    if (inside(a, corners) || inside(b, corners)) return true;
    return corners.some((p, i) => segmentsCross(a, b, p, corners[(i + 1) % corners.length]));
  });
}
