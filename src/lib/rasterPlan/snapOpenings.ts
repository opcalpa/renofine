/**
 * The vision model's doors and windows (pixel boxes) snapped to the walls of our own reading
 * (BACKLOG picture-import-held-out-scoreboard-2026-10-19, hybrid): the model takes the drawing's
 * style, the geometry takes the precision. One function for the app and the eval, so both read alike.
 */
import type { PlanWall } from '../vectorPlan/planWalls.ts';
import type { DoorLine } from './doorGaps.ts';
import { isClosedRoom, isOutdoorRoom } from './seeds.ts';

/** left, top, right, bottom in the picture's pixels. */
export type OpeningBox = [number, number, number, number];

export interface SnappedOpening {
  /** Along the wall's centre line, in mm. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
  /**
   * A door's leaf opens to the side its box lies on (the model's box covers the swing). The hinge end is not in a box,
   * so it is the opening's start; only the side is read.
   */
  swing?: { hinge: { x: number; y: number }; leaf: { x: number; y: number } };
}

/** A box this far off the wall's centre line, as a share of the door's width, says which side the leaf opens to. */
const SWING_SIDE_SHARE = 0.15;

/** A box reaches a wall within half its diagonal plus this (held-out 19 okt: a door's box sits on its swing). */
const REACH_MM = 150;
/** Two boxes on the same spot of a wall are one opening. */
const SAME_SPOT_MM = 300;
const DOOR_WIDTH_MM: [number, number] = [600, 1200];
const MIN_WINDOW_MM = 400;
/** A door box longer than this along its wall is a wall's stretch, not a door (Treor 26 okt: 2 000 mm down the kitchen's side). */
const MAX_DOOR_BOX_MM = 1.5 * DOOR_WIDTH_MM[1];

export function snapOpenings(boxes: OpeningBox[], walls: PlanWall[], mmPerPx: number, kind: 'door' | 'window'): SnappedOpening[] {
  const out: SnappedOpening[] = [];
  for (const [l, t, r, b] of boxes) {
    const cx = ((l + r) / 2) * mmPerPx, cy = ((t + b) / 2) * mmPerPx;
    const reach = (Math.hypot(r - l, b - t) / 2) * mmPerPx + REACH_MM;
    let best: { w: PlanWall; d: number; u: number } | null = null;
    for (const w of walls) {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
      if (L2 <= 0) continue;
      const u = Math.max(0, Math.min(1, ((cx - w.x1) * dx + (cy - w.y1) * dy) / L2));
      const d = Math.hypot(cx - (w.x1 + dx * u), cy - (w.y1 + dy * u));
      if (d <= reach + w.thicknessMm / 2 && (!best || d < best.d)) best = { w, d, u };
    }
    if (!best) continue;
    const { w } = best;
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    // The box's extent along the wall is the opening's width.
    const along = [[l, t], [r, t], [l, b], [r, b]].map(([x, y]) => (x * mmPerPx - w.x1) * ux + (y * mmPerPx - w.y1) * uy);
    const mid = best.u * L;
    let width = Math.max(...along) - Math.min(...along);
    if (kind === 'door' && width > MAX_DOOR_BOX_MM) continue;
    width = kind === 'door' ? Math.min(DOOR_WIDTH_MM[1], Math.max(DOOR_WIDTH_MM[0], width)) : Math.max(MIN_WINDOW_MM, width);
    // On the wall: a box past a wall's end sits at that end (placing it past the end lost 2 of 10 pictures, 19 okt).
    const s0 = Math.max(0, mid - width / 2), s1 = Math.min(L, mid + width / 2);
    const x = w.x1 + ux * mid, y = w.y1 + uy * mid;
    if (out.some((o) => Math.hypot((o.x1 + o.x2) / 2 - x, (o.y1 + o.y2) / 2 - y) < SAME_SPOT_MM)) continue;
    const opening: SnappedOpening = { x1: w.x1 + ux * s0, y1: w.y1 + uy * s0, x2: w.x1 + ux * s1, y2: w.y1 + uy * s1, thicknessMm: w.thicknessMm };
    const side = (cx - x) * -uy + (cy - y) * ux;
    if (kind === 'door' && Math.abs(side) >= SWING_SIDE_SHARE * width) {
      const n = Math.sign(side);
      opening.swing = { hinge: { x: opening.x1, y: opening.y1 }, leaf: { x: opening.x1 - uy * n * width, y: opening.y1 + ux * n * width } };
    }
    out.push(opening);
  }
  return out;
}


/** The model's doors are used when it sees at least this many on the picture (beslut 20 okt: one or two is a misreading). */
const MIN_MODEL_DOORS = 3;
/** A geometry passage wider than a door stays beside the model's doors: an open plan it never calls a door. */
const OPEN_PLAN_MM = 1100;

type Line = { x1: number; y1: number; x2: number; y2: number; swing?: SnappedOpening['swing'] };
type Pt = { x: number; y: number };
/**
 * A door-wide gap the walls leave with no door drawn in it, in mm; `closes` when a room beside it has a door by what
 * it is, `sides` the outlines of the rooms it parts.
 */
export type Doorway = Line & { closes: boolean; sides: Pt[][] };

/**
 * The geometry's door lines apart from its doorways (seeds.ts shuts every door-wide gap so the rooms grow apart). A
 * gap into a bedroom or a bathroom is its door; anywhere else it is an opening in the wall (Carl 26 okt: the corridor
 * into Treor's kitchen is an opening, not a wall and not a door).
 */
export function splitDoorways(lines: DoorLine[], rooms: { name: string; points: Pt[] }[], toMm: (l: DoorLine) => Line, mmPerPx: number): { doors: Line[]; doorways: Doorway[] } {
  // Indoor rooms only: a way out to a balcony, a patio or a veranda is the model's door or window to call (ho01, ho09).
  const beside = (l: DoorLine) => [l.a, l.b].filter((i) => i >= 0 && rooms[i] && !isOutdoorRoom(rooms[i].name)).map((i) => rooms[i]);
  return {
    doors: lines.filter((l) => !l.doorway).map(toMm),
    doorways: lines.filter((l) => l.doorway).map((l) => ({
      ...toMm(l),
      closes: beside(l).some((r) => isClosedRoom(r.name)),
      sides: beside(l).map((r) => r.points.map((p) => ({ x: p.x * mmPerPx, y: p.y * mmPerPx }))),
    })),
  };
}

/**
 * Which doors a picture gets (BACKLOG picture-import-held-out-scoreboard, beslut A 20 okt): the model's when it saw at
 * least three raw boxes (the plan draws door leaves in a style it knows), else the geometry's door lines and passages.
 * With the model's doors only passages wider than a door stay, and none on a model door's spot. A model door cut
 * shorter than a door in a doorway takes the doorway's own line (the gap is exact, the box is not). A doorway the model saw no door in is kept
 * where it is the only way between its two rooms (Treor's bath, the corridor into its kitchen): a door into a room
 * that closes, else an opening. One to the outside is not (held-out ho09: six of them sat in window gaps). Lines in mm.
 */
export function chooseDoors(rawModelDoors: number, modelDoors: SnappedOpening[], doors: Line[], passages: Line[], doorways: Doorway[] = []): { doors: Line[]; passages: Line[]; fromModel: boolean } {
  const plain = ({ closes: _closes, sides: _sides, ...l }: Doorway): Line => l;
  if (rawModelDoors < MIN_MODEL_DOORS || !modelDoors.length) {
    return { doors: [...doors, ...doorways.filter((d) => d.closes).map(plain)], passages: [...passages, ...doorways.filter((d) => !d.closes).map(plain)], fromModel: false };
  }
  const mid = (l: Line) => ({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 });
  const apart = (a: Line, b: Line, reach: number) => { const m = mid(a), n = mid(b); return Math.hypot(n.x - m.x, n.y - m.y) >= reach; };
  // A door in the same gap lies on the gap's line and overlaps it along the wall (a box's middle sits off the gap's).
  const sameGap = (w: Doorway, d: Line) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    const along = [d.x1, d.x2].map((x, i) => (x - w.x1) * ux + ([d.y1, d.y2][i] - w.y1) * uy);
    const m = mid(d), off = Math.abs((m.x - w.x1) * -uy + (m.y - w.y1) * ux);
    return off <= SAME_SPOT_MM && Math.max(...along) > 0 && Math.min(...along) < L;
  };
  const used: Line[] = modelDoors.map(({ x1, y1, x2, y2, swing }) => {
    // Only one cut short at a wall's end (Treor's 320 mm by the kitchen); a door that fits keeps its place (ho03, ho04).
    const gap = Math.hypot(x2 - x1, y2 - y1) < DOOR_WIDTH_MM[0] ? doorways.find((w) => sameGap(w, { x1, y1, x2, y2 })) : undefined;
    return { ...(gap ? plain(gap) : { x1, y1, x2, y2 }), ...(swing ? { swing } : {}) };
  });
  const open = passages.filter((p) => Math.hypot(p.x2 - p.x1, p.y2 - p.y1) >= OPEN_PLAN_MM && used.every((d) => apart(p, d, SAME_SPOT_MM)));
  const ways = [...used, ...open];
  const between = (w: Doorway) => ways.some((d) => w.sides.every((o) => leadsInto(o, mid(d))));
  const missed: Doorway[] = [];
  // One gap read twice (ho09's hall) is one opening.
  for (const w of doorways) if (w.sides.length === 2 && [...ways, ...missed].every((d) => !sameGap(w, d)) && !between(w)) missed.push(w);
  return { doors: [...used, ...missed.filter((w) => w.closes).map(plain)], passages: [...open, ...missed.filter((w) => !w.closes).map(plain)], fromModel: true };
}

/**
 * An opening leads into a room when its middle lies this close to the room's outline: half a thick wall
 * plus the hand's width a picture's door line sits off the wall (doorReachMm 300).
 */
const LEADS_IN_MM = 550;

/**
 * Whether each room is kept (beslut C 20 okt): a nameless area no opening leads into is no room (the sheet's
 * frame closing off the yard on ho04). Doors and passages lead in from both sides. A window leads into a nameless
 * area only when no named room lies at it too: a stair well with only its windows is a space (ho12), but the yard
 * beside the sauna's window is outside (blind granskning 3, ho04). Named rooms are always kept. Points and lines in mm.
 */
/** An opening's middle lies within LEADS_IN_MM of the room's outline. */
function leadsInto(pts: Pt[], p: Pt): boolean {
  return pts.some((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const u = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    return Math.hypot(p.x - (a.x + dx * u), p.y - (a.y + dy * u)) <= LEADS_IN_MM;
  });
}

export function reachedRooms(rooms: { unnamed: boolean; points: Pt[] }[], ways: Line[], windows: Line[] = []): boolean[] {
  const mid = (l: Line) => ({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 });
  const named = rooms.filter((r) => !r.unnamed);
  const inward = [
    ...ways.map(mid),
    ...windows.map(mid).filter((m) => !named.some((r) => leadsInto(r.points, m))),
  ];
  return rooms.map((r) => !r.unnamed || inward.some((m) => leadsInto(r.points, m)));
}
