/**
 * Land a sheet's floor hatching on the rooms it covers: the hatch that the
 * wall reader throws away (`hatch.ts`) is the floor plan's whole message.
 *
 * A hatch that covers most of a room is that room's floor; one that covers a
 * part (the kitchen end of a living room, the grey strip down a corridor) is a
 * floor zone inside it. What a hatch MEANS — material, laying, keep or replace —
 * comes from the sheet's own legend when its text can be read (a swatch with
 * words next to it), otherwise from the pattern alone (`KIND_FACTS`). Jossi's
 * sheets draw their text as strokes, so for them it is the pattern.
 *
 * Everything in mm in the plan's frame (page points × mmPerPt), like the rooms.
 * Pure apart from polygon-clipping: runs in the browser and in the evals.
 */
import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import type { HatchArea, HatchGrid, HatchKind } from './hatch.ts';

type Pt = { x: number; y: number };
export type FloorStateFact = 'keep' | 'refinish' | 'new' | 'newMatching';

export interface FloorFacts {
  /** A FLOOR_FINISH_CHOICES value (roomFinish.ts). */
  material: string | null;
  /** A FloorPatternId (surfacePatterns.ts). */
  pattern: string | null;
  state: FloorStateFact | null;
  kind: HatchKind;
}

/**
 * Why a zone is there, as far as the sheet shows it. A narrow strip of new
 * floor laid to match is a patch where something comes out (a wall, a
 * wardrobe); a wider one is a part of the room relaid to match the rest; a
 * zone of another kind is simply another floor. `place` is a name written
 * inside the zone when the sheet stores it as text ("KÖK").
 */
export interface ZoneWhy {
  reason: 'patch' | 'matching' | 'differs';
  place: string | null;
}

export interface RoomFloor {
  /** The room's own floor, when one hatch covers most of it. */
  floor: FloorFacts | null;
  /** Parts of the room with another floor, outline in mm. */
  zones: { points: Pt[]; facts: FloorFacts; areaMm2: number; widthMm: number; why: ZoneWhy }[];
}

/**
 * The pattern alone. Carpet, tiles and stone are what is being laid; a tone
 * between wood floors is the patch that is laid to match them (Jossi's
 * legend, and the common way a renovation drawing marks it); a herringbone on
 * a renovation drawing is the existing parquet, which gets sanded.
 */
const KIND_FACTS: Record<HatchKind, Omit<FloorFacts, 'kind'>> = {
  dots: { material: 'matta', pattern: 'textile', state: 'new' },
  herringbone: { material: 'parkett', pattern: 'herringbone', state: 'refinish' },
  tiles: { material: 'klinker', pattern: 'tileGrid', state: 'new' },
  stone: { material: 'sten', pattern: 'largeTile', state: 'new' },
  solid: { material: null, pattern: null, state: 'new' },
};

/** A smaller hatch inside a room is a zone when it is at least this big (a laundry niche is 0.7 m²). */
const ZONE_MIN_MM2 = 0.3e6;
/** Share of a room a hatch must cover to be the room's own floor; less is a zone. */
const FLOOR_MIN_SHARE = 0.4;
/** A matching zone no wider than this is a patch strip (a removed wall is 70–250 mm, a wardrobe 600). */
const PATCH_MAX_WIDTH_MM = 700;
/** Room interiors are sampled on this grid, mm. */
const SAMPLE_MM = 100;

export interface LegendLabel {
  text: string;
  /** Page points. */
  x: number;
  y: number;
}

export function landFloorLayer(
  areas: HatchArea[],
  grid: HatchGrid,
  rooms: { points: Pt[] }[],
  mmPerPt: number,
  labels: LegendLabel[] = [],
): RoomFloor[] {
  const cellMm = grid.cell * mmPerPt;
  const owner = new Int32Array(grid.cols * grid.rows).fill(-1);
  areas.forEach((a, i) => a.cells?.forEach((c) => (owner[c] = i)));
  const toMm = (p: Pt) => ({ x: p.x * mmPerPt, y: p.y * mmPerPt });
  const rings = areas.map((a) => a.ring?.map(toMm));
  const holes = areas.map((a) => a.holes?.map((h) => h.map(toMm)) ?? []);

  // Each ring's box, so a sample far from a fill costs four comparisons, not a polygon walk.
  const boxes = rings.map((r) => r && { x0: Math.min(...r.map((q) => q.x)), x1: Math.max(...r.map((q) => q.x)), y0: Math.min(...r.map((q) => q.y)), y1: Math.max(...r.map((q) => q.y)) });
  const areaAt = (p: Pt): number => {
    // A tone is drawn on top of the hatch around it: it wins where both are.
    for (let i = 0; i < areas.length; i++) {
      const b = boxes[i];
      if (!b || p.x < b.x0 || p.x > b.x1 || p.y < b.y0 || p.y > b.y1) continue;
      if (inside(p, rings[i]!) && !holes[i].some((h) => inside(p, h))) return i;
    }
    const cx = Math.floor(p.x / cellMm), cy = Math.floor(p.y / cellMm);
    if (cx < 0 || cy < 0 || cx >= grid.cols || cy >= grid.rows) return -1;
    return owner[cy * grid.cols + cx];
  };

  const { read: legend, swatches } = readLegend(areas, rooms, areaAt, mmPerPt, labels, cellMm, grid);
  // A hatch's cells run on under the tones drawn on top of it (a grey frame
  // round a herringbone floor): as a zone, the hatch is only what shows.
  const tones = areas.flatMap((a, i): MultiPolygon[] => (rings[i] ? [shapeOf(a, rings[i], holes[i], grid, cellMm)] : []));
  const onTop = (shape: MultiPolygon, i: number): MultiPolygon =>
    rings[i] || !tones.length || !shape.length ? shape : polygonClipping.difference(shape, ...tones);
  const hasWood = areas.some((a) => a.kind === 'herringbone');
  // What a pattern MEANS (kept, sanded, laid to match) is a drawing convention,
  // and a sheet only uses one when it has a legend: swatches outside every
  // room, even when their words are strokes (Jossi; not every swatch is found). Without one
  // the import says what is drawn and nothing more; the person adds the rest
  // (blind review 5 Nov: a kitchen tone became "Parkett · nytt, matchar
  // befintligt" on a sheet that says nothing of the sort).
  const factsOf = (i: number): FloorFacts => {
    const kind = areas[i].kind;
    const read = legend.get(kind);
    if (read) return { ...KIND_FACTS[kind], ...read, kind };
    if (!swatches.size) return { ...KIND_FACTS[kind], state: null, kind };
    if (kind === 'solid' && hasWood) return { ...KIND_FACTS.herringbone, state: 'newMatching', kind };
    return { ...KIND_FACTS[kind], kind };
  };
  const saysNothing = (f: FloorFacts) => !f.material && !f.pattern && !f.state;

  return rooms.map((room) => {
    const counts = new Map<number, number>();
    let samples = 0;
    for (const p of samplePoints(room.points)) {
      samples++;
      const a = areaAt(p);
      if (a >= 0) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    if (!samples) return { floor: null, zones: [] };
    // One floor per kind: two herringbone areas in one room are one floor.
    const byKind = new Map<string, { n: number; areas: number[] }>();
    for (const [a, n] of counts) {
      const key = JSON.stringify(factsOf(a));
      const k = byKind.get(key) ?? { n: 0, areas: [] };
      k.n += n;
      k.areas.push(a);
      byKind.set(key, k);
    }
    const ranked = [...byKind].sort((a, b) => b[1].n - a[1].n);
    const [top] = ranked;
    // A room always has its own floor — the hatch covering most of it — and a
    // zone is only ever a difference on top. With no floor of its own, a room
    // split between two hatches looked like it had no floor at all (Carl
    // 2026-10-14: "zoner ... som inte visar samma golv som resten av rummet").
    // …but only when it does cover most of it: a 0.3 m² tile patch at a door made 28 m² klinker (el-plan, 19 Oct).
    const topFacts = top ? (JSON.parse(top[0]) as FloorFacts) : null;
    const floor = topFacts && !saysNothing(topFacts) && top[1].n >= FLOOR_MIN_SHARE * samples ? topFacts : null;
    const zones: RoomFloor['zones'] = [];
    for (const [key, { n, areas: ids }] of ranked) {
      if (floor && key === top[0]) continue;
      if (n * SAMPLE_MM * SAMPLE_MM < ZONE_MIN_MM2) continue;
      const facts = JSON.parse(key) as FloorFacts;
      // A zone exists only when we know why (CLAUDE.md): a tone that says nothing is not one.
      if (saysNothing(facts)) continue;
      for (const piece of clipToRoom(ids.map((i) => onTop(shapeOf(areas[i], rings[i], holes[i], grid, cellMm), i)), room.points)) {
        if (piece.areaMm2 < ZONE_MIN_MM2) continue;
        const reason = facts.state !== 'newMatching' ? 'differs' : piece.widthMm <= PATCH_MAX_WIDTH_MM ? 'patch' : 'matching';
        zones.push({ ...piece, facts, why: { reason, place: placeIn(piece.points, labels, mmPerPt) } });
      }
    }
    return promoteWholeRoomZone({ floor, zones }, room.points);
  });
}

/** A zone this much of the room is the room's floor (CLAUDE.md: a zone is a floor that differs from the room's). */
const WHOLE_ROOM_SHARE = 0.9;

/**
 * A zone covering (nearly) the whole room is the room's own floor, never a zone over it: the sampled share can fall
 * under FLOOR_MIN_SHARE while the clipped outline covers the room, and the zone then hid the room's floor (Rum 4,
 * Furusundsgatan 14, 26 nov: klinker over the whole bathroom, the photos' mosaic invisible under it).
 */
export function promoteWholeRoomZone(landed: RoomFloor, roomPoints: Pt[]): RoomFloor {
  const roomArea = ringArea(roomPoints);
  if (!(roomArea > 0)) return landed;
  const whole = landed.zones.find((z) => z.areaMm2 >= WHOLE_ROOM_SHARE * roomArea);
  if (!whole) return landed;
  return { floor: whole.facts, zones: landed.zones.filter((z) => z !== whole) };
}

/** Points on a SAMPLE_MM grid inside the polygon. */
function* samplePoints(points: Pt[]): Generator<Pt> {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  for (let y = Math.min(...ys) + SAMPLE_MM / 2; y < Math.max(...ys); y += SAMPLE_MM) {
    for (let x = Math.min(...xs) + SAMPLE_MM / 2; x < Math.max(...xs); x += SAMPLE_MM) {
      if (inside({ x, y }, points)) yield { x, y };
    }
  }
}

const closed = (r: Pt[]) => [...r, r[0]].map((p) => [p.x, p.y] as [number, number]);

function shapeOf(area: HatchArea, ring: Pt[] | undefined, holes: Pt[][], grid: HatchGrid, cellMm: number): MultiPolygon {
  if (ring) return [[closed(ring), ...holes.map(closed)]];
  // Cell squares, merged row by row first so the union stays cheap.
  const rows = new Map<number, number[]>();
  for (const c of area.cells ?? []) {
    const y = (c / grid.cols) | 0;
    const list = rows.get(y) ?? [];
    list.push(c % grid.cols);
    rows.set(y, list);
  }
  const strips: Polygon[] = [];
  for (const [y, xs] of rows) {
    xs.sort((a, b) => a - b);
    let start = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      if (i < xs.length && xs[i] === xs[i - 1] + 1) continue;
      const x0 = start * cellMm, x1 = (xs[i - 1] + 1) * cellMm, y0 = y * cellMm, y1 = (y + 1) * cellMm;
      strips.push([[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]);
      if (i < xs.length) start = xs[i];
    }
  }
  return strips.length ? polygonClipping.union(strips[0], ...strips.slice(1)) : [];
}

/**
 * The pieces of the shapes inside the room, one outline each. A zone is one
 * ring, so a piece with a hole (a tone framing a hatch) gets a zero-width cut
 * from the hole to the outline: the same area, drawn and measured right.
 */
function clipToRoom(shapes: MultiPolygon[], room: Pt[]): { points: Pt[]; areaMm2: number; widthMm: number }[] {
  const merged = shapes.length > 1 ? polygonClipping.union(shapes[0], ...shapes.slice(1)) : shapes[0];
  if (!merged?.length) return [];
  const roomPoly: Polygon = [closed(room)];
  return polygonClipping.intersection(merged, roomPoly).map((poly) => {
    const [outer, ...inner] = poly.map((ring) => simplify(ring.slice(0, -1).map(([x, y]) => ({ x, y })), 20));
    const areaMm2 = ringArea(outer) - inner.reduce((s, h) => s + ringArea(h), 0);
    // Mean width: a strip or a frame of width w has area ≈ w × half its edge length.
    const edge = [outer, ...inner].reduce((s, r) => s + perimeter(r), 0);
    return { points: inner.length ? bridgeHoles(outer, inner) : outer, areaMm2, widthMm: edge ? (2 * areaMm2) / edge : 0 };
  });
}

/**
 * One ring for an outline with holes: walk out to each hole and back along the
 * same line. The line is the shortest one that crosses no edge, so a second
 * hole's cut never runs through the first.
 */
export function bridgeHoles(outer: Pt[], holes: Pt[][]): Pt[] {
  const signed = (r: Pt[]) => r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0);
  let ring = [...outer];
  // A hole walks the other way round, or the cut-out counts as area.
  holes = holes.map((h) => (Math.sign(signed(h)) === Math.sign(signed(outer)) ? [...h].reverse() : h));
  holes.forEach((hole, h) => {
    const others = holes.filter((_, k) => k !== h);
    const pairs: { i: number; j: number; d: number }[] = [];
    ring.forEach((p, i) => hole.forEach((q, j) => pairs.push({ i, j, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 })));
    pairs.sort((a, b) => a.d - b.d);
    const clear = (a: Pt, b: Pt) => [ring, hole, ...others].every((r) => r.every((p, k) => !crosses(a, b, p, r[(k + 1) % r.length])));
    const { i, j } = pairs.find(({ i, j }) => clear(ring[i], hole[j])) ?? pairs[0];
    const around = [...hole.slice(j), ...hole.slice(0, j), hole[j]];
    ring = [...ring.slice(0, i + 1), ...around, ring[i], ...ring.slice(i + 1)];
  });
  return ring;
}

/** Do the segments cross in their interiors (shared end points do not count)? */
function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const same = (p: Pt, q: Pt) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/**
 * A legend is a swatch of hatch outside every room with words beside it.
 * Each hatch kind takes the facts of its swatch's words. Only text the PDF
 * stores as text can be read; a swatch without it falls back to KIND_FACTS.
 * `swatches` is every kind the sheet explains, read or not.
 */
function readLegend(
  areas: HatchArea[],
  rooms: { points: Pt[] }[],
  areaAt: (p: Pt) => number,
  mmPerPt: number,
  labels: LegendLabel[],
  cellMm: number,
  grid: HatchGrid,
): { read: Map<HatchKind, Partial<FloorFacts>>; swatches: Set<HatchKind> } {
  const out = new Map<HatchKind, Partial<FloorFacts>>();
  const swatches = new Set<HatchKind>();
  areas.forEach((a, i) => {
    const box = boxOf(a, grid, cellMm, mmPerPt);
    if (!box) return;
    const c = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
    if (rooms.some((r) => inside(c, r.points)) || areaAt(c) !== i) return;
    swatches.add(a.kind);
    if (!labels.length) return;
    // Words to the right of the swatch, starting within a swatch width of it.
    const w = box.x1 - box.x0, h = box.y1 - box.y0;
    const words = labels
      .map((l) => ({ ...l, x: l.x * mmPerPt, y: l.y * mmPerPt }))
      .filter((l) => l.x >= box.x1 - w * 0.2 && l.x <= box.x1 + w * 3 && l.y >= box.y0 - h * 0.6 && l.y <= box.y1 + h * 0.6)
      .map((l) => l.text)
      .join(' ');
    const read = factsFromWords(words);
    if (read && !out.has(a.kind)) out.set(a.kind, read);
  });
  return { read: out, swatches };
}

/** What a legend line says, Swedish or English. Null when it says nothing we know. */
export function factsFromWords(words: string): Partial<FloorFacts> | null {
  const t = words.toLowerCase();
  if (!t.trim()) return null;
  const facts: Partial<FloorFacts> = {};
  if (/match|matchande|lika befintlig|som befintlig/.test(t)) facts.state = 'newMatching';
  else if (/sand|slip|refinish|renover|lack/.test(t)) facts.state = 'refinish';
  else if (/\bnew\b|\bny\b|\bnytt\b|\bnya\b/.test(t)) facts.state = 'new';
  else if (/existing|befintlig|behålls|keep/.test(t)) facts.state = 'keep';
  if (/carpet|matta|textil/.test(t)) facts.material = 'matta';
  else if (/stone|sten|marmor|kalksten|granit/.test(t)) facts.material = 'sten';
  else if (/ceramic|klinker|tile/.test(t)) facts.material = 'klinker';
  else if (/kakel/.test(t)) facts.material = 'kakel';
  else if (/parquet|parkett|wood|trä|ek\b|oak/.test(t)) facts.material = 'parkett';
  else if (/vinyl/.test(t)) facts.material = 'vinyl';
  else if (/concrete|betong|microcement|mikrocement/.test(t)) facts.material = 'betong';
  return Object.keys(facts).length ? facts : null;
}

function boxOf(a: HatchArea, grid: HatchGrid, cellMm: number, mmPerPt: number) {
  if (a.ring) {
    const xs = a.ring.map((p) => p.x * mmPerPt), ys = a.ring.map((p) => p.y * mmPerPt);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  if (!a.cells?.length) return null;
  const xs = a.cells.map((c) => c % grid.cols), ys = a.cells.map((c) => (c / grid.cols) | 0);
  return {
    x0: Math.min(...xs) * cellMm,
    x1: (Math.max(...xs) + 1) * cellMm,
    y0: Math.min(...ys) * cellMm,
    y1: (Math.max(...ys) + 1) * cellMm,
  };
}

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function perimeter(pts: Pt[]): number {
  return pts.reduce((s, p, i) => s + Math.hypot(pts[(i + 1) % pts.length].x - p.x, pts[(i + 1) % pts.length].y - p.y), 0);
}

/** A name written inside the zone (not a legend line, which says what a floor is). */
function placeIn(points: Pt[], labels: LegendLabel[], mmPerPt: number): string | null {
  for (const l of labels) {
    const text = l.text.trim();
    if (text.length < 2 || /\d/.test(text) || factsFromWords(text)) continue;
    if (inside({ x: l.x * mmPerPt, y: l.y * mmPerPt }, points)) return text;
  }
  return null;
}

function ringArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/**
 * Drop points that sit on the line from the last point kept to the next one.
 * Against the last KEPT point, not the original neighbour: two near-collinear
 * points in a row would otherwise both go and cut a corner off.
 */
function simplify(points: Pt[], tolMm: number): Pt[] {
  if (points.length <= 4) return points;
  const off = (a: Pt, b: Pt, c: Pt) =>
    Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / (Math.hypot(c.x - a.x, c.y - a.y) || 1);
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    if (off(out[out.length - 1], points[i], next) > tolMm) out.push(points[i]);
  }
  if (out.length > 3 && off(out[out.length - 1], out[0], out[1]) <= tolMm) out.shift();
  return out.length >= 3 ? out : points;
}
