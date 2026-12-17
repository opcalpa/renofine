/**
 * A sofa with ends of its own (sofa-ends-and-corner, Carl 16 dec): a divansoffa, a hörnsoffa, a U, with or without
 * armrests. One layout in mm, read by the plan, the wall view and 3D, so the three agree. Local frame as the other
 * rules: x along the width from the left seen from the front, y from the back (0) toward the front (d), z up.
 */
import { seg } from './prims';
import type { FurnitureSolid } from './furnitureRules';
import { SOFA_ENDS, type Prim, type SofaEnd, type SofaShape } from './types';

/** A straight part this deep when nothing else is said, mm (a three-seater). */
export const SOFA_BODY_MM = 900;
/** A chaise this wide when nothing else is said, mm. */
export const CHAISE_MM = 900;
/** A cushion per this much seat, as on a straight sofa. */
const SEAT_MM = 650;

const forward = (e: SofaEnd) => e === 'chaise' || e === 'corner';
const armAt = (s: SofaShape, side: 'left' | 'right') => (side === 'left' ? s.leftArm : s.rightArm) ?? true;

/** The ends a sofa has: its own over the card's; null for a plain sofa, straight with an armrest at each end. */
export function sofaShapeOf(cardEnds: SofaShape | undefined, own: SofaShape | undefined): SofaShape | null {
  const s = own ?? cardEnds;
  if (!s) return null;
  if (s.left === 'straight' && s.right === 'straight' && armAt(s, 'left') && armAt(s, 'right')) return null;
  return s;
}

/** Whether these ends reach forward of the straight part (a chaise or a corner on either end). */
export const reachesForward = (s: SofaShape | null | undefined) => !!s && (forward(s.left) || forward(s.right));

interface End {
  kind: SofaEnd;
  arm: boolean;
  /** How wide the end piece is along the sofa (its armrest, or the whole forward piece), mm. */
  width: number;
}

interface Layout {
  w: number;
  d: number;
  body: number;
  /** An armrest's thickness, mm. */
  armW: number;
  back: number;
  left: End;
  right: End;
  /** Where the straight part's seats start and end along x. */
  seatFrom: number;
  seatTo: number;
  seats: number;
}

function layout(w: number, d: number, s: SofaShape): Layout {
  const armW = Math.min(180, w * 0.12);
  const body = Math.max(Math.min(400, d), Math.min(d, s.bodyMM ?? SOFA_BODY_MM));
  const back = Math.min(220, body * 0.25);
  // Both forward ends together never take more than the width less half a seat between them.
  const room = Math.max(0, w - SEAT_MM * 0.5);
  const endOf = (side: 'left' | 'right'): End => {
    const kind = s[side];
    const arm = armAt(s, side);
    if (!forward(kind)) return { kind, arm, width: arm ? armW : 0 };
    const want = (side === 'left' ? s.leftMM : s.rightMM) ?? (kind === 'corner' ? body : CHAISE_MM);
    return { kind, arm, width: Math.max(armW + 200, Math.min(want, forward(s.left) && forward(s.right) ? room / 2 : room)) };
  };
  const left = endOf('left');
  const right = endOf('right');
  const seatFrom = left.width;
  const seatTo = w - right.width;
  return { w, d, body, armW, back, left, right, seatFrom, seatTo, seats: Math.max(1, Math.round((seatTo - seatFrom) / SEAT_MM)) };
}

/** How many seats the straight part has at this size: a cushion per ~650 mm (the sofa's name follows it). */
export function sofaSeats(w: number, d: number, s: SofaShape | null): number {
  return layout(w, d, s ?? { left: 'straight', right: 'straight' }).seats;
}

/** Where the back of the straight part starts, seen from the end: after the armrest, or after the corner's own back. */
const backFrom = (l: Layout, e: End) => (e.kind === 'corner' ? l.back : e.arm ? l.armW : 0);
/** Where a corner's seats end in front: at its armrest, or at the front edge. */
const legEnd = (l: Layout, e: End) => (e.arm ? l.d - l.armW : l.d);

/** The outline seen from above, x y pairs clockwise from the back left. */
function outline(l: Layout): number[] {
  const { w, d, body } = l;
  const pts = [0, 0, w, 0];
  if (forward(l.right.kind)) pts.push(w, d, w - l.right.width, d, w - l.right.width, body);
  else pts.push(w, body);
  if (forward(l.left.kind)) pts.push(l.left.width, body, l.left.width, d, 0, d);
  else pts.push(0, body);
  return pts;
}

/** An end piece's lines in plan, drawn for the left end; `mx` mirrors it to the right. */
function endPlan(l: Layout, e: End, mx: (x: number) => number): Prim[] {
  const s = (x1: number, y1: number, x2: number, y2: number) => seg(mx(x1), y1, mx(x2), y2);
  const { armW, back, body, d } = l;
  switch (e.kind) {
    case 'straight':
      return e.arm ? [s(armW, back, armW, body)] : [];
    case 'chaise':
      // Its armrest runs the whole length on the outside; one long cushion inside it.
      return [...(e.arm ? [s(armW, back, armW, d)] : []), s(e.width, back, e.width, body)];
    case 'corner': {
      // The back turns the corner and runs forward; an armrest, if it has one, closes its front.
      const end = legEnd(l, e);
      const out: Prim[] = [s(back, back, back, end), s(e.width, back, e.width, body), s(back, body, e.width, body)];
      if (e.arm) out.push(s(back, end, e.width, end));
      const leg = end - body;
      const n = Math.max(1, Math.round(leg / SEAT_MM));
      for (let i = 1; i < n; i++) out.push(s(back, body + (leg * i) / n, e.width, body + (leg * i) / n));
      return out;
    }
    default:
      return [];
  }
}

/** The sofa from above: its outline on paper, the back, the armrests and the cushions as hairlines. */
export function sofaPlan(w: number, d: number, s: SofaShape): Prim[] {
  const l = layout(w, d, s);
  const out: Prim[] = [{ t: 'poly', pts: outline(l), closed: true, line: 'outline', fill: 'paper' }, seg(backFrom(l, l.left), l.back, w - backFrom(l, l.right), l.back)];
  out.push(...endPlan(l, l.left, (x) => x), ...endPlan(l, l.right, (x) => w - x));
  for (let i = 1; i < l.seats; i++) {
    const x = l.seatFrom + ((l.seatTo - l.seatFrom) * i) / l.seats;
    out.push(seg(x, l.back, x, l.body));
  }
  return out;
}

/** The sofa from the front: each end shows its armrest's height where it has one, else the seat. */
export function sofaElevation(w: number, h: number, s: SofaShape): Prim[] {
  // The front view knows no depth: the straight part is as deep as it says, which is all a corner's width needs.
  const l = layout(w, Number.MAX_SAFE_INTEGER, s);
  const leg = Math.min(70, h * 0.09);
  const armTop = h * 0.32;
  const seat = h * 0.55;
  const shoulder = (e: End) => (!e.arm ? 0 : e.kind === 'corner' ? e.width : l.armW);
  const wl = shoulder(l.left);
  const wr = shoulder(l.right);
  const out: Prim[] = [
    { t: 'poly', pts: [0, wl ? armTop : 0, wl, wl ? armTop : 0, wl, 0, w - wr, 0, w - wr, wr ? armTop : 0, w, wr ? armTop : 0, w, h - leg, 0, h - leg], closed: true, line: 'outline', fill: 'paper' },
    seg(wl, seat, w - wr, seat),
  ];
  if (wl) out.push(seg(wl, armTop, wl, h - leg));
  if (wr) out.push(seg(w - wr, armTop, w - wr, h - leg));
  const from = Math.max(wl, l.seatFrom);
  const to = Math.min(w - wr, l.seatTo);
  for (let i = 1; i < l.seats; i++) {
    const x = from + ((to - from) * i) / l.seats;
    out.push(seg(x, 0, x, seat));
  }
  out.push({ t: 'rect', x: Math.min(40, w * 0.02), y: h - leg, w: 30, h: leg, line: 'hair' }, { t: 'rect', x: w - Math.min(40, w * 0.02) - 30, y: h - leg, w: 30, h: leg, line: 'hair' });
  return out;
}

const block = (x: number, y: number, z: number, w: number, d: number, h: number): FurnitureSolid => ({ x, y, z, w, d, h });

/** The sofa in 3D as blocks: base, back, armrests, cushions and legs, all inside w × d × h. */
export function sofaSolids(w: number, d: number, h: number, s: SofaShape): FurnitureSolid[] {
  const l = layout(w, d, s);
  const leg = Math.min(70, h * 0.09);
  const base = h * 0.32;
  const seatTop = h * 0.5;
  const armTop = h * 0.72;
  const gap = 12;
  const { armW, back, body } = l;
  const out: FurnitureSolid[] = [];
  // The straight part: its back between the ends, its base and cushions.
  const bx0 = backFrom(l, l.left);
  const bx1 = w - backFrom(l, l.right);
  out.push(block(bx0, 0, leg, bx1 - bx0, back, h - leg), block(l.seatFrom, back, leg, l.seatTo - l.seatFrom, body - back, base - leg));
  const cw = (l.seatTo - l.seatFrom - gap * (l.seats - 1)) / l.seats;
  for (let i = 0; i < l.seats; i++) out.push(block(l.seatFrom + i * (cw + gap), back, base, cw, body - back, seatTop - base));
  for (const [e, right] of [
    [l.left, false],
    [l.right, true],
  ] as const) {
    // Drawn for the left end, mirrored over to the right.
    const put = (b: FurnitureSolid) => out.push(right ? { ...b, x: w - b.x - b.w } : b);
    const inner = e.arm ? armW : 0;
    switch (e.kind) {
      case 'straight':
        if (e.arm) put(block(0, 0, leg, armW, body, armTop - leg));
        break;
      case 'chaise':
        if (e.arm) put(block(0, 0, leg, armW, d, armTop - leg));
        put(block(inner, back, leg, e.width - inner, d - back, base - leg));
        put(block(inner, back, base, e.width - inner - gap / 2, d - back, seatTop - base));
        break;
      case 'corner': {
        const end = legEnd(l, e);
        put(block(0, 0, leg, back, end, h - leg));
        if (e.arm) put(block(0, end, leg, e.width, armW, armTop - leg));
        put(block(back, back, leg, e.width - back, end - back, base - leg));
        put(block(back, back, base, e.width - back - gap / 2, body - back, seatTop - base));
        const leg0 = body + gap;
        const run = end - leg0;
        const n = Math.max(1, Math.round(run / SEAT_MM));
        const ch = (run - gap * (n - 1)) / n;
        for (let i = 0; i < n; i++) put(block(back, leg0 + i * (ch + gap), base, e.width - back - gap / 2, ch, seatTop - base));
        break;
      }
      default:
        break;
    }
  }
  // Legs under the outline's corners.
  const lg = 40;
  const legAt = (x: number, y: number) => out.push(block(Math.min(Math.max(x, 0), w - lg), Math.min(Math.max(y, 0), d - lg), 0, lg, lg, leg));
  legAt(20, 20);
  legAt(w - 20 - lg, 20);
  legAt(20, (forward(l.left.kind) ? d : body) - 20 - lg);
  legAt(w - 20 - lg, (forward(l.right.kind) ? d : body) - 20 - lg);
  if (forward(l.left.kind)) legAt(l.left.width - 20 - lg, d - 20 - lg);
  if (forward(l.right.kind)) legAt(w - l.right.width + 20, d - 20 - lg);
  return out;
}

const mmOrUndefined = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
const boolOrUndefined = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

/** One stored end: a kind, and the armrest an older value carried in it ('arm' = straight with, 'none' = without). */
function readEnd(v: unknown): { kind: SofaEnd; arm?: boolean } | null {
  if ((SOFA_ENDS as readonly unknown[]).includes(v)) return { kind: v as SofaEnd };
  if (v === 'arm') return { kind: 'straight', arm: true };
  if (v === 'none') return { kind: 'straight', arm: false };
  return null;
}

/** A sofa's own ends as stored (`metadata.sofa`), or undefined when there are none or they do not read. */
export function sofaFromMeta(raw: unknown): SofaShape | undefined {
  const r = raw as Record<string, unknown> | null | undefined;
  const left = readEnd(r?.left);
  const right = readEnd(r?.right);
  if (!r || !left || !right) return undefined;
  return {
    left: left.kind,
    right: right.kind,
    leftArm: boolOrUndefined(r.leftArm) ?? left.arm,
    rightArm: boolOrUndefined(r.rightArm) ?? right.arm,
    leftMM: mmOrUndefined(r.leftMM),
    rightMM: mmOrUndefined(r.rightMM),
    bodyMM: mmOrUndefined(r.bodyMM),
  };
}
