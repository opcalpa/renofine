/**
 * Read the elevations (wall views) off an architect's sheet: Jossi's kitchen
 * sheet has AA and BB, her bathroom sheet AA–DD, beside a plan of the room.
 *
 * An elevation is found from its floor line and its ceiling line: two long
 * horizontals over the same stretch, a room's height apart (2.2–3.3 m). A
 * plan has long parallel lines too, but as wall pairs a wall's thickness
 * apart, or rooms apart at no fixed height. Its inner width runs between
 * the cut walls (the tallest verticals near its ends), which is what a wall
 * page in the wall view measures, so a view can be matched to a wall by length.
 *
 * Out of each view:
 * - the tiled band: a tile hatch from the floor up, its top edge in mm (a mirror
 *   or a door is a hole in the tiles, not the band's top);
 * - the cabinets: fronts are closed boxes; fronts in one column (same left and
 *   right edge, stacked) are one cabinet, sorted by where they hang: from the
 *   floor to worktop height = base, from the floor to near the ceiling = tall,
 *   above 1.2 m = wall cabinet.
 *
 * All positions in mm from the view's inner left end and from the floor,
 * as seen from inside the room — the way the wall view draws a wall.
 * Pure (its helpers too): runs in the browser and in the evals.
 */
import { elevationDoors, type ElevationDoor } from './elevationDoors.ts';
import type { HatchArea, HatchGrid } from './hatch.ts';
import type { Segment } from './segments.ts';

export type BoxKind = 'base' | 'wall' | 'tall' | 'worktop';

export interface ElevationBox {
  kind: BoxKind;
  leftMm: number;
  rightMm: number;
  bottomMm: number;
  topMm: number;
  /** Fronts stacked in the column (drawers, doors). */
  fronts: number;
}

export interface ElevationView {
  /** Page points: the inner ends (cut walls) and the floor and top lines. */
  x0: number;
  x1: number;
  floorY: number;
  topY: number;
  widthMm: number;
  heightMm: number;
  /** Tiles from the floor up to this height, mm; null when the wall is not tiled. */
  tileTopMm: number | null;
  /** Share of the view's width the tiles cover (a wet room's wall ~1, a kitchen's splash end less). */
  tileShare: number;
  boxes: ElevationBox[];
  /** Doors standing on the floor line: tells a door wall from the equally long wall opposite. */
  doors: ElevationDoor[];
}

type Box = { x0: number; y0: number; x1: number; y1: number };

/** A floor line is at least this long, mm (a WC wall is 0.9 m). */
const FLOOR_MIN_MM = 600;
/** A view reaches at most this far above its floor line, mm. */
const VIEW_MAX_MM = 3300;
/** A line this far below a floor line, over half its length, makes it a plan's wall pair, mm. */
const WALL_PAIR_MM: [number, number] = [40, 450];
/** An end vertical sits this close to the view's end, page points… */
const END_TOL_PT = 10;
/** …and rises this share of floor to ceiling (a wall cut above a counter still counts). */
const END_SHARE = 0.6;
/** A tile grid read from its lines: rows across this share of the view… */
const GRID_ROW_COVER = 0.4;
/** …this far apart (mosaic to large format), mm… */
const GRID_STEP_MM: [number, number] = [20, 300];
/** …evenly (this share of the step)… */
const GRID_SLACK = 0.15;
/** …and at least this many rows. */
const GRID_ROWS_MIN = 6;
/** A tiled band may start this high (behind a bath or a vanity), mm. */
const BAND_FOOT_MM = 700;
/** A cut wall's inner face runs this share of floor to ceiling (a shower pipe or a glass edge does not). */
const CUT_FACE_SHARE = 0.9;
/** A cut wall at a view's end is at most this thick, mm. */
const CUT_WALL_MAX_MM = 300;
/** A door swing's chord: a 600–1100 mm leaf's quarter circle, mm. */
const SWING_MM: [number, number] = [800, 1600];
/** Fronts in one column share their edges within this, mm. */
const COLUMN_TOL_MM = 20;
/** A front is at least this big both ways, mm (handles and plinths are smaller). */
const FRONT_MIN_MM = 150;
/** Floor to ceiling, mm: a room's height. */
const CEILING_MM: [number, number] = [2200, 3300];
/** Ceiling pieces this close end to end are one line, mm. */
const CEILING_GAP_MM = 30;
/** The ceiling line covers at least this share of the floor line. */
const CEILING_COVER = 0.6;

export function findElevations(
  segments: Segment[],
  areas: HatchArea[],
  grid: HatchGrid,
  mmPerPt: number,
  /** Curve end points: a door swing marks a plan, which an elevation never has. */
  arcs: { x1: number; y1: number; x2: number; y2: number }[] = [],
  /** Told why each floor-line candidate was turned down (evals). */
  why?: (floor: { x0: number; x1: number; y: number }, reason: string) => void,
): ElevationView[] {
  const mm = (pt: number) => pt * mmPerPt;
  const loops = loopBoxes(segments);

  // Long horizontals, longest first so a doubled line counts once.
  const longH = segments
    .filter((s) => Math.abs(s.y1 - s.y2) < 0.3 && mm(Math.abs(s.x2 - s.x1)) >= FLOOR_MIN_MM)
    .map((s) => ({ x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), y: s.y1 }))
    .sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));

  const horizontals = segments
    .filter((s) => Math.abs(s.y1 - s.y2) < 0.3 && Math.abs(s.x2 - s.x1) > 4)
    .map((s) => ({ x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), y: s.y1, boxed: !!s.loop }));
  // Tile rows are loose lines; a cabinet front's edges belong to its box.
  const loose = horizontals.filter((h) => !h.boxed);

  const views: ElevationView[] = [];
  for (const f of longH) {
    if (views.some((v) => f.y >= v.topY - 2 && f.y <= v.floorY + 4 && f.x0 < v.x1 && f.x1 > v.x0)) continue;
    // Part of a longer line (the sheet's border under the title block) is no floor.
    if (longH.some((g) => Math.abs(g.y - f.y) < 0.5 && g.x1 - g.x0 > 1.5 * (f.x1 - f.x0) && overlap(g, f) >= 0.9 * (f.x1 - f.x0))) {
      why?.(f, 'del av en längre linje (bladets ram)');
      continue;
    }
    // The ceiling: lines straight above, a room's height up, together over most of
    // the floor (a ceiling is often drawn in pieces at one height).
    const ceiling = ceilingOver(f, horizontals, mmPerPt);
    if (!ceiling) {
      why?.(f, 'inget tak');
      continue;
    }
    // Things standing on the "ceiling" from above make it another view's floor.
    const onTop = loops.filter((b) => Math.abs(b.y1 - ceiling.y) < 2 && b.y0 < ceiling.y - 10 && b.x0 >= ceiling.x0 - 2 && b.x1 <= ceiling.x1 + 2);
    if (onTop.length >= 2) {
      why?.(f, 'taket är en annan vys golv');
      continue;
    }
    // A plan's wall is a pair of lines a wall's thickness apart: an elevation's floor
    // has nothing just below it, and its ceiling nothing just above it.
    const pairedWith = (line: { x0: number; x1: number; y: number }, dir: 1 | -1) =>
      horizontals.some((g) => {
        const d = mm((g.y - line.y) * dir);
        return d >= WALL_PAIR_MM[0] && d <= WALL_PAIR_MM[1] && overlap(g, line) >= 0.5 * (line.x1 - line.x0);
      });
    const paired = pairedWith(f, 1) || pairedWith(ceiling, -1);
    if (paired) {
      why?.(f, 'väggpar (planvy)');
      continue;
    }
    // Inner ends: a cut wall drawn as two faces ends the view at its inner face.
    const ends = { x0: Math.max(f.x0, ceiling.x0), x1: Math.min(f.x1, ceiling.x1) };
    const risers = segments
      .filter((s) => Math.abs(s.x1 - s.x2) < 0.3 && Math.max(s.y1, s.y2) - Math.min(s.y1, s.y2) >= CUT_FACE_SHARE * (f.y - ceiling.y))
      .filter((s) => Math.min(s.y1, s.y2) >= ceiling.y - 3 && Math.max(s.y1, s.y2) <= f.y + 3)
      .map((s) => s.x1);
    const nearLeft = risers.filter((x) => x >= ends.x0 - 2 && mm(x - ends.x0) <= CUT_WALL_MAX_MM);
    const nearRight = risers.filter((x) => x <= ends.x1 + 2 && mm(ends.x1 - x) <= CUT_WALL_MAX_MM);
    const x0 = nearLeft.length ? Math.max(...nearLeft) : ends.x0;
    const x1 = nearRight.length ? Math.min(...nearRight) : ends.x1;
    // At least one end closes floor to ceiling: a cut wall or the view's frame.
    const closes = (x: number) =>
      segments.some(
        (s) =>
          Math.abs(s.x1 - s.x2) < 0.3 &&
          Math.abs(s.x1 - x) <= END_TOL_PT &&
          Math.min(s.y1, s.y2) <= ceiling.y + 3 &&
          Math.max(s.y1, s.y2) - Math.min(s.y1, s.y2) >= END_SHARE * (f.y - ceiling.y),
      );
    if (!closes(x0) && !closes(x1)) {
      why?.(f, 'ingen vägg golv–tak i ändarna');
      continue;
    }
    // A door swing (a quarter circle a door's width across) is a plan, never an elevation.
    const swing = arcs.some((a) => {
      const chord = mm(Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
      const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2;
      return chord >= SWING_MM[0] && chord <= SWING_MM[1] && mx > x0 && mx < x1 && my > ceiling.y && my < f.y;
    });
    if (swing) {
      why?.(f, 'dörrbåge (planvy)');
      continue;
    }
    const reach = VIEW_MAX_MM / mmPerPt;
    const above = (b: Box) => b.x0 >= x0 - 2 && b.x1 <= x1 + 2 && b.y1 <= f.y + 2 && b.y0 >= f.y - reach;
    const topY = ceiling.y;
    const content = loops.filter((b) => above(b) && b.y0 >= topY - 2);
    const fromCells = edgeOf(tileTop({ x0, x1, y0: topY, y1: f.y }, areas, grid, mmPerPt), { x0, x1, y: f.y }, horizontals, mmPerPt, grid.cell);
    const fromLines = gridTop({ x0, x1, y0: topY, y1: f.y }, horizontals, mmPerPt);
    const tileTopMm = fromCells === null ? fromLines : fromLines === null ? fromCells : Math.max(fromCells, fromLines);
    const boxes = cabinets(content, x0, f.y, mmPerPt, x1 - x0, f.y - topY);
    // Something stands in it: cabinets, tiles from the floor, or things on the floor line.
    const standing = content.filter((b) => mm(f.y - b.y1) < 120 && !(b.x1 - b.x0 >= 0.9 * (x1 - x0)));
    if (!boxes.length && tileTopMm === null && standing.length < 2) {
      why?.(f, 'inget står i den');
      continue;
    }
    views.push({
      x0,
      x1,
      floorY: f.y,
      topY,
      widthMm: Math.round(mm(x1 - x0)),
      heightMm: Math.round(mm(f.y - topY)),
      tileTopMm,
      tileShare: tileTopMm === null ? 0 : tileCover({ x0, x1, y0: f.y - tileTopMm / mmPerPt, y1: f.y }, areas, grid, loose),
      boxes,
      // A tall cabinet is door-sized too: a door is never one of the view's cabinets.
      doors: elevationDoors(segments, { x0, x1, floorY: f.y }, mmPerPt).filter(
        (d) => !boxes.some((b) => b.kind === 'tall' && b.leftMm < d.rightMm - 50 && d.leftMm < b.rightMm - 50),
      ),
    });
  }
  // A view inside another (a niche's sill read as a floor) gives way to the one standing on the real floor.
  const kept = views.filter(
    (v) => !views.some((o) => o !== v && o.floorY > v.floorY + 4 && overlap(o, v) >= 0.5 * (v.x1 - v.x0) && v.floorY > o.topY + 4),
  );
  return kept.sort((a, b) => a.floorY - b.floorY || a.x0 - b.x0);
}

/** The ceiling over a floor line: same-height lines a room's height up, covering most of it together. */
function ceilingOver(f: { x0: number; x1: number; y: number }, lines: { x0: number; x1: number; y: number }[], mmPerPt: number) {
  const byY = new Map<number, { x0: number; x1: number; y: number }[]>();
  for (const l of lines) {
    const up = (f.y - l.y) * mmPerPt;
    if (up < CEILING_MM[0] || up > CEILING_MM[1] || overlap(l, f) <= 0) continue;
    const k = Math.round(l.y * 2);
    byY.set(k, [...(byY.get(k) ?? []), l]);
  }
  let best: { x0: number; x1: number; y: number; cover: number } | null = null;
  const found: { x0: number; x1: number; y: number; cover: number }[] = [];
  for (const group of byY.values()) {
    // The pieces that join the longest one (gaps of a few mm), clipped to the floor.
    const spans = group.map((l) => [Math.max(l.x0, f.x0), Math.min(l.x1, f.x1)]).sort((a, b) => a[0] - b[0]);
    const longest = spans.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    let lo = longest[0], hi = longest[1];
    const gap = CEILING_GAP_MM / mmPerPt;
    for (let grew = true; grew; ) {
      grew = false;
      for (const [a, b] of spans) {
        if (a < lo && b >= lo - gap) { lo = a; grew = true; }
        if (b > hi && a <= hi + gap) { hi = b; grew = true; }
      }
    }
    const cover = hi - lo;
    if (cover < CEILING_COVER * (f.x1 - f.x0)) continue;
    found.push({ x0: lo, x1: hi, y: group[0].y, cover });
  }
  // The topmost line that covers about as much as the best: the ceiling, not a
  // tile edge or a cabinet top below it.
  const most = Math.max(0, ...found.map((c) => c.cover));
  for (const c of found) if (c.cover >= 0.9 * most && (!best || c.y < best.y)) best = c;
  return best;
}

/**
 * How much of the band's width has tiles: tile cells by column, or tile rows
 * (lines inside the band) by their spans, whichever says more.
 */
function tileCover(band: Box, areas: HatchArea[], grid: HatchGrid, lines: { x0: number; x1: number; y: number }[]): number {
  const w = band.x1 - band.x0;
  if (w <= 0) return 0;
  const cols = new Set<number>();
  for (const a of areas) {
    if (a.kind !== 'tiles' || !a.cells) continue;
    for (const c of a.cells) {
      const cx = c % grid.cols, cy = (c / grid.cols) | 0;
      const x = (cx + 0.5) * grid.cell, y = (cy + 0.5) * grid.cell;
      if (x >= band.x0 && x <= band.x1 && y >= band.y0 && y <= band.y1) cols.add(cx);
    }
  }
  const byCells = (cols.size * grid.cell) / w;
  const spans = lines
    .filter((l) => l.y > band.y0 + 0.5 && l.y < band.y1 - 0.5)
    .map((l) => [Math.max(l.x0, band.x0), Math.min(l.x1, band.x1)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let covered = 0, end = band.x0;
  for (const [a, b] of spans) {
    if (b <= end) continue;
    covered += b - Math.max(a, end);
    end = b;
  }
  return Math.min(1, Math.max(byCells, covered / w));
}

/** Bounding boxes of closed subpaths, page points. */
function loopBoxes(segments: Segment[]): Box[] {
  const by = new Map<object, Box>();
  for (const s of segments) {
    if (!s.loop) continue;
    const b = by.get(s.loop) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    b.x0 = Math.min(b.x0, s.x1, s.x2);
    b.y0 = Math.min(b.y0, s.y1, s.y2);
    b.x1 = Math.max(b.x1, s.x1, s.x2);
    b.y1 = Math.max(b.y1, s.y1, s.y2);
    by.set(s.loop, b);
  }
  return [...by.values()];
}

/**
 * The tiled band's top: in each grid column of the view that has tiles, the
 * highest tile cell; the band is the height most columns reach (a mirror or a
 * door lowers a few columns, it does not lower the band).
 */
function tileTop(view: Box, areas: HatchArea[], grid: HatchGrid, mmPerPt: number): number | null {
  const tops = new Map<number, number>();
  const bottoms = new Map<number, number>();
  for (const a of areas) {
    if (a.kind !== 'tiles' || !a.cells) continue;
    for (const c of a.cells) {
      const cx = c % grid.cols, cy = (c / grid.cols) | 0;
      const x = (cx + 0.5) * grid.cell, y = cy * grid.cell;
      if (x < view.x0 || x > view.x1 || y + grid.cell < view.y0 || y > view.y1) continue;
      tops.set(cx, Math.min(tops.get(cx) ?? Infinity, Math.max(y, view.y0)));
      bottoms.set(cx, Math.max(bottoms.get(cx) ?? -Infinity, y + grid.cell));
    }
  }
  // A band starts at the floor (a vanity or a tub may hide its foot): tiles that
  // stop well short of the floor are lettering or a splashback.
  for (const [cx, b] of bottoms) if ((view.y1 - b) * mmPerPt > BAND_FOOT_MM) tops.delete(cx);
  const cols = Math.max(1, Math.round((view.x1 - view.x0) / grid.cell));
  if (tops.size < cols * 0.3) return null;
  const sorted = [...tops.values()].sort((a, b) => a - b);
  const band = sorted[Math.floor(sorted.length * 0.25)];
  return Math.round(((view.y1 - band) * mmPerPt) / 10) * 10;
}

/**
 * Fronts grouped into cabinets: one column, stacked, then sorted by where they
 * hang. Only in a view with a worktop: without one (a bathroom) a tall box is
 * a door or a shower screen, not a cabinet.
 */
function cabinets(boxes: Box[], x0: number, floorY: number, mmPerPt: number, w: number, h: number): ElevationBox[] {
  // The view's own frame is not a front.
  boxes = boxes.filter((b) => !(b.x1 - b.x0 >= 0.9 * w && b.y1 - b.y0 >= 0.9 * h));
  const toMm = (b: Box) => ({
    leftMm: (b.x0 - x0) * mmPerPt,
    rightMm: (b.x1 - x0) * mmPerPt,
    bottomMm: (floorY - b.y1) * mmPerPt,
    topMm: (floorY - b.y0) * mmPerPt,
  });
  const fronts = boxes.map(toMm).filter((b) => b.rightMm - b.leftMm >= FRONT_MIN_MM && b.topMm - b.bottomMm >= FRONT_MIN_MM);
  const worktops = boxes
    .map(toMm)
    .filter((b) => b.rightMm - b.leftMm >= 400 && b.topMm - b.bottomMm < 60 && b.bottomMm > 700 && b.bottomMm < 1000);
  if (!worktops.length) return [];
  const cols: { leftMm: number; rightMm: number; parts: typeof fronts }[] = [];
  for (const f of fronts.sort((a, b) => a.bottomMm - b.bottomMm)) {
    const col = cols.find(
      (c) =>
        Math.abs(c.leftMm - f.leftMm) <= COLUMN_TOL_MM &&
        Math.abs(c.rightMm - f.rightMm) <= COLUMN_TOL_MM &&
        Math.abs(Math.max(...c.parts.map((p) => p.topMm)) - f.bottomMm) <= 30,
    );
    if (col) col.parts.push(f);
    else cols.push({ leftMm: f.leftMm, rightMm: f.rightMm, parts: [f] });
  }
  const out: ElevationBox[] = cols.map((c) => {
    const bottomMm = Math.min(...c.parts.map((p) => p.bottomMm));
    const topMm = Math.max(...c.parts.map((p) => p.topMm));
    const kind: BoxKind = bottomMm > 1200 ? 'wall' : topMm > 1800 ? 'tall' : 'base';
    return { kind, leftMm: round(c.leftMm), rightMm: round(c.rightMm), bottomMm: round(bottomMm), topMm: round(topMm), fronts: c.parts.length };
  });
  for (const w of worktops) out.push({ kind: 'worktop', leftMm: round(w.leftMm), rightMm: round(w.rightMm), bottomMm: round(w.bottomMm), topMm: round(w.topMm), fronts: 0 });
  return out.sort((a, b) => a.leftMm - b.leftMm || a.bottomMm - b.bottomMm);
}

const round = (v: number) => Math.round(v);

/**
 * A tile grid the hatch step left in place (its rows are uneven where a WC or a
 * plate breaks them): rows across most of the view, evenly spaced, rising from
 * near the floor. The top row is the band's edge.
 */
function gridTop(view: Box, lines: { x0: number; x1: number; y: number }[], mmPerPt: number): number | null {
  const w = view.x1 - view.x0;
  const byY = new Map<number, number>();
  for (const l of lines) {
    if (l.y <= view.y0 + 1 || l.y >= view.y1 - 0.5) continue;
    const k = Math.round(l.y * 2) / 2;
    byY.set(k, (byY.get(k) ?? 0) + overlap(l, view));
  }
  const rows = [...byY].filter(([, cover]) => cover >= GRID_ROW_COVER * w).map(([y]) => y).sort((a, b) => b - a);
  let best: number | null = null;
  for (let i = 0; i < rows.length; i++) {
    if ((view.y1 - rows[i]) * mmPerPt > BAND_FOOT_MM) break;
    const step = i + 1 < rows.length ? rows[i] - rows[i + 1] : 0;
    if (step * mmPerPt < GRID_STEP_MM[0] || step * mmPerPt > GRID_STEP_MM[1]) continue;
    let j = i + 1;
    while (j + 1 < rows.length && Math.abs(rows[j] - rows[j + 1] - step) <= GRID_SLACK * step) j++;
    if (j - i + 1 >= GRID_ROWS_MIN) best = Math.min(best ?? Infinity, rows[j]);
  }
  return best === null ? null : Math.round(((view.y1 - best) * mmPerPt) / 10) * 10;
}

/**
 * The tiled band's top read off the cells is a cell (~170 mm at 1:20) coarse;
 * the tile/paint edge is drawn as a line across the wall, so the band snaps
 * to the line within a cell of it that runs across most of the view.
 */
function edgeOf(
  cellTopMm: number | null,
  view: { x0: number; x1: number; y: number },
  lines: { x0: number; x1: number; y: number }[],
  mmPerPt: number,
  cell: number,
): number | null {
  if (cellTopMm === null) return null;
  const yCell = view.y - cellTopMm / mmPerPt;
  const across = lines.filter((l) => Math.abs(l.y - yCell) <= cell * 1.2 && overlap(l, view) >= 0.3 * (view.x1 - view.x0));
  if (!across.length) return cellTopMm;
  const best = across.reduce((a, b) => (Math.abs(b.y - yCell) < Math.abs(a.y - yCell) ? b : a));
  return Math.round(((view.y - best.y) * mmPerPt) / 10) * 10;
}

const overlap = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
