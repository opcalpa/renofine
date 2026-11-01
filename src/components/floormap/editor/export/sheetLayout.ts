/**
 * A drawing sheet on paper (BACKLOG sheet-export-with-title-block): the
 * views laid out in rows at one scale, and down the right the notes, the
 * legend, the scale bar, the north arrow and the title block (projekt,
 * adress, ritad av, datum, rev, skala, blad), Jossi's Bathroom sheet as the
 * model. Everything in paper mm; the views are placed 1 : scale, so a
 * 1 000 mm wall is 20 mm long on a 1:50 sheet and can be measured with a ruler.
 *
 * Pure: views in, one page of items out, plus whether they fitted.
 */

import { INK, PEN, circleSegs, lineSegs, placeOnPaper, polySegs, rectSegs, stroke, transformItems, type Box, type DItem, type Seg } from './drawing';

export type PaperSize = 'A3' | 'A4';
/** Landscape, mm. */
export const PAPER: Record<PaperSize, { w: number; h: number }> = { A3: { w: 420, h: 297 }, A4: { w: 297, h: 210 } };
/** The scales a sheet is drawn in: 1:20 or 1:25 for a room, 1:50 for a flat, 1:100 when the flat is large. */
export const SCALES = [20, 25, 50, 100] as const;
export type Scale = (typeof SCALES)[number];

const MARGIN = 8;
const PAD = 5;
const GAP = 10;
/** Between the views of one row: their own dimension lines already keep them apart (a 2 m bathroom's four walls fit one A3 row at 1:25). */
const VIEW_GAP = 7;
/** Room for the view's title under it. */
const TITLE_H = 6;
const COLUMN: Record<PaperSize, number> = { A3: 92, A4: 74 };

/** Paper mm a length in the model takes at 1 : scale. Exported for the scale test. */
export const paperMm = (modelMm: number, scale: number) => modelMm / scale;

export interface ViewBlock {
  title: string;
  items: DItem[];
  /** Model mm, text included. */
  bounds: Box;
  /** Start a new row (the room sheet's plan under its wall views). */
  newRow?: boolean;
}

export interface TitleBlockFields {
  project: string;
  address: string;
  drawnBy: string;
  date: string;
  /** The revision this sheet is: the newest row's letter, unless the user wrote another. */
  rev: string;
  /** The revision rows, newest on top: "B · 2026-10-22 · 1 vägg flyttad". At least one. */
  revRows: SheetRevRow[];
  sheetName: string;
  /** "1/2" when a sheet runs over two pages. */
  page?: string;
}

export interface SheetRevRow {
  rev: string;
  date: string;
  /** What changed, or the version's name, or "Första utgåvan". */
  text: string;
}

/** The title block keeps this many rows; older revisions stay in the planner's Versioner. */
export const MAX_REV_ROWS = 4;
const REV_ROW_H = 3.2;

export type LegendRow =
  | { kind: 'swatch'; fill: string; label: string }
  | { kind: 'dashed'; label: string }
  | { kind: 'symbol'; segs: Seg[]; dashed?: boolean; label: string };

export interface SheetInput {
  paper: PaperSize;
  scale: number;
  views: ViewBlock[];
  title: TitleBlockFields;
  notes: string[];
  /** Numbered work instructions ("1  Underskåp: …"), wrapped in the column under the notes. */
  instructions?: string[];
  legend: LegendRow[];
  /** Labels the sheet's own furniture uses, in the reader's language. */
  words: SheetWords;
}

export interface SheetWords {
  notesTitle: string;
  instructionsTitle?: string;
  /** The last line when the column is full: "… och 3 till, se planeraren". */
  moreInstructions?: (n: number) => string;
  legendTitle: string;
  project: string;
  address: string;
  drawnBy: string;
  date: string;
  rev: string;
  scale: string;
  sheet: string;
  north: string;
  metres: (n: number) => string;
}

export interface SheetPage {
  w: number;
  h: number;
  items: DItem[];
  /** Every view fitted inside the drawing area at this scale. */
  fits: boolean;
  scale: number;
  paper: PaperSize;
}

export const scaleLabel = (scale: number) => `1:${scale}`;

interface Placed {
  block: ViewBlock;
  w: number;
  h: number;
  x: number;
  y: number;
}

interface Zone {
  x: number;
  y0: number;
  y1: number;
}

/**
 * Rows of views, left to right from the top, wrapping at the area's width.
 * A row that would run into a corner box (the notes at the top right, the
 * title block at the bottom right) stops short of it, the way Jossi's views
 * fill the sheet and leave the title block its corner.
 */
function flow(views: ViewBlock[], scale: number, area: Box, zones: Zone[]): { placed: Placed[]; fits: boolean; w: number; h: number } {
  const sized = views.map((block) => ({ block, w: Math.max(paperMm(block.bounds.w, scale), 30), h: paperMm(block.bounds.h, scale) + TITLE_H }));
  const placed: Placed[] = [];
  let i = 0;
  let y = 0;
  let fits = true;
  const limitAt = (y0: number, y1: number) =>
    Math.min(area.w, ...zones.filter((z) => area.y + y1 > z.y0 && area.y + y0 < z.y1).map((z) => z.x - GAP - area.x));
  const rowH = (r: Placed[]) => Math.max(...r.map((p) => p.h));
  const rowW = (r: Placed[]) => Math.max(...r.map((p) => p.x + p.w));
  while (i < sized.length) {
    // Fill a row at full width; if it then reaches into a corner box, fill it again up to the box.
    const fill = (limit: number) => {
      const row: Placed[] = [];
      let x = 0;
      for (let j = i; j < sized.length; j++) {
        const s = sized[j];
        if (row.length && (s.block.newRow || x + s.w > limit)) break;
        row.push({ ...s, x, y: 0 });
        x += s.w + VIEW_GAP;
      }
      return row;
    };
    let row = fill(area.w);
    const limit = limitAt(y, y + rowH(row));
    if (rowW(row) > limit) {
      row = fill(limit);
      if (rowW(row) > limitAt(y, y + rowH(row))) fits = false;
    }
    const h = rowH(row);
    for (const p of row) placed.push({ ...p, y: y + (h - p.h) });
    i += row.length;
    y += h + GAP;
  }
  const h = Math.max(0, y - GAP);
  if (h > area.h + 0.01) fits = false;
  const w = placed.length ? Math.max(...placed.map((p) => p.x + p.w)) : 0;
  return { placed, fits, w, h };
}

export function composeSheet(input: SheetInput): SheetPage {
  const { paper, scale, views, title, notes, legend, words } = input;
  const { w: W, h: H } = PAPER[paper];
  const col = COLUMN[paper];
  const items: DItem[] = [];

  // The frame, and the column's left edge.
  items.push(stroke(rectSegs(MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN), 'heavy'));
  const colX = W - MARGIN - col;

  // ── Title block, scale bar and north arrow, bottom right ──
  const cx = colX + 4;
  const tb = titleBlock(colX, H - MARGIN, col, title, scale, words);
  items.push(...tb.items);
  const barY = tb.top - 12;
  items.push(...scaleBar(cx, barY, col - 30, scale, words));
  items.push(...northArrow(colX + col - 10, barY - 3, words.north));

  // ── Notes and legend stacked above them: the whole top of the sheet stays free for the views ──
  // Instructions wrap to the column; a hanging indent keeps each number clear of its text.
  const lineChars = Math.floor((col - 14) / ((1.7 / 0.72) * 0.52));
  const fixedH = 6 + 3.6 * notes.length + (legend.length ? 10 + 5.2 * legend.length : 0);
  const room = Math.max(0, Math.floor((barY - 14 - fixedH - MARGIN - 16) / 3.2));
  const instructionLines = wrapNotes(input.instructions ?? [], lineChars, room, words.moreInstructions ?? ((n) => `+${n}`));
  const notesH = fixedH + (instructionLines.length ? 10 + 3.2 * instructionLines.length : 0);
  const cornerTop = barY - 14 - notesH;
  let y = cornerTop + 4;
  const heading = (s: string) => {
    items.push({ k: 'text', x: cx, y, text: s.toLocaleUpperCase('sv-SE'), size: 2.2, anchor: 'start', color: INK.ink });
    items.push(stroke(lineSegs(cx, y + 2.2, cx + col - 10, y + 2.2), 'hair'));
    y += 6;
  };
  heading(words.notesTitle);
  for (const n of notes) {
    items.push({ k: 'text', x: cx, y, text: n, size: 1.7, anchor: 'start', color: INK.ink });
    y += 3.6;
  }
  if (instructionLines.length) {
    y += 4;
    heading(words.instructionsTitle ?? '');
    for (const l of instructionLines) {
      items.push({ k: 'text', x: cx + (l.indent ? 4 : 0), y, text: l.text, size: 1.7, anchor: 'start', color: INK.ink });
      y += 3.2;
    }
  }
  if (legend.length) {
    y += 4;
    heading(words.legendTitle);
    for (const row of legend) {
      const sx = cx, sy = y - 2, sw = 8, sh = 4;
      const mx = sx + sw / 2, my = sy + sh / 2;
      if (row.kind === 'swatch') items.push({ k: 'path', segs: rectSegs(sx, sy, sw, sh), fill: row.fill, stroke: INK.ink, width: PEN.hair });
      else if (row.kind === 'dashed') items.push({ k: 'path', segs: rectSegs(sx, sy, sw, sh), stroke: INK.ink, width: PEN.hair, dash: [1, 0.7] });
      else {
        const segs = row.segs.map((s): Seg => (s[0] === 'Z' ? s : s[0] === 'C' ? ['C', s[1] + mx, s[2] + my, s[3] + mx, s[4] + my, s[5] + mx, s[6] + my] : [s[0], s[1] + mx, s[2] + my]));
        items.push({ k: 'path', segs, stroke: INK.ink, width: PEN.hair, dash: row.dashed ? [0.8, 0.5] : undefined });
      }
      items.push({ k: 'text', x: sx + sw + 3, y, text: row.label, size: 1.7, anchor: 'start', color: INK.ink });
      y += 5.2;
    }
  }

  // ── Views ──
  const area: Box = { x: MARGIN + PAD, y: MARGIN + PAD, w: W - 2 * MARGIN - 2 * PAD, h: H - 2 * MARGIN - 2 * PAD };
  const single = views.length === 1;
  // One view (a whole plan) sits centred left of the column; several flow around the corner boxes.
  const laid = single
    ? flow(views, scale, { ...area, w: colX - GAP - area.x }, [])
    : flow(views, scale, area, [{ x: colX, y0: cornerTop, y1: H }]);
  // Views that keep clear of the column are centred on the free paper, so a small room does not sit in a corner.
  const clear = single || laid.w <= colX - GAP - area.x;
  const ox = clear ? area.x + Math.max(0, (colX - GAP - area.x - laid.w) / 2) : area.x;
  const oy = clear ? area.y + Math.max(0, (area.h - laid.h) / 2) : area.y;
  for (const p of laid.placed) {
    const px = ox + p.x, py = oy + p.y;
    const m = placeOnPaper(p.block.bounds.x, p.block.bounds.y, px, py, scale);
    items.push(...transformItems(p.block.items, m));
    items.push({ k: 'text', x: px, y: py + p.h - TITLE_H / 2 + 1, text: `${p.block.title}  ${scaleLabel(scale)}`, size: 2.4, anchor: 'start', color: INK.ink });
  }

  return { w: W, h: H, items, fits: laid.fits, scale, paper };
}

/**
 * Notes broken into lines of `chars`, continuation lines indented. Whole notes only: past `max`
 * lines the notes left out are counted in a last line, so no instruction is cut mid-sentence.
 */
export function wrapNotes(notes: string[], chars: number, max: number, more: (n: number) => string): { text: string; indent: boolean }[] {
  const out: { text: string; indent: boolean }[] = [];
  for (let i = 0; i < notes.length; i++) {
    const lines: string[] = [];
    let line = '';
    for (const word of notes[i].split(' ')) {
      const width = lines.length ? chars - 3 : chars;
      if (line && `${line} ${word}`.length > width) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    if (out.length + lines.length > max - (i < notes.length - 1 ? 1 : 0)) {
      out.push({ text: more(notes.length - i), indent: false });
      break;
    }
    lines.forEach((text, k) => out.push({ text, indent: k > 0 }));
  }
  return out;
}

/** `s` cut with an ellipsis so it stays inside `width` paper mm at cap height `size`. */
export function fitText(s: string, width: number, size: number): string {
  const max = Math.floor(width / ((size / 0.72) * 0.52));
  return s.length <= max ? s : `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** Jossi's title block: rev rows, project, address, date and drawn by, scale, sheet, rev. */
function titleBlock(x: number, bottom: number, w: number, f: TitleBlockFields, scale: number, words: SheetWords): { items: DItem[]; top: number } {
  const revRows = f.revRows.slice(0, MAX_REV_ROWS);
  const rows = [3 + REV_ROW_H * Math.max(1, revRows.length), 10, 7, 8, 8];
  const h = rows.reduce((a, b) => a + b, 0);
  const top = bottom - h;
  const items: DItem[] = [];
  items.push({ k: 'path', segs: rectSegs(x, top, w, h), fill: INK.paper, stroke: INK.ink, width: PEN.outline });
  let y = top;
  const label = (lx: number, ly: number, s: string) => items.push({ k: 'text', x: lx + 1.2, y: ly + 1.8, text: s.toLocaleUpperCase('sv-SE'), size: 1.1, anchor: 'start', color: INK.hidden });
  const value = (lx: number, ly: number, s: string, size = 2.2) => items.push({ k: 'text', x: lx + 1.2, y: ly, text: s, size, anchor: 'start', color: INK.ink });
  const hline = (ly: number) => items.push(stroke(lineSegs(x, ly, x + w, ly), 'hair'));
  const vline = (lx: number, y0: number, y1: number) => items.push(stroke(lineSegs(lx, y0, lx, y1), 'hair'));

  // Rev rows: what each revision changed, newest on top, as on Jossi's sheets.
  label(x, y, words.rev);
  revRows.forEach((r, i) => value(x, y + 4.6 + i * REV_ROW_H, fitText(`${r.rev} · ${r.date} · ${r.text}`, w - 2.4, 1.6), 1.6));
  y += rows[0];
  hline(y);
  value(x, y + 5.5, f.project || ' ', 3.2);
  y += rows[1];
  hline(y);
  label(x, y, words.address);
  value(x, y + 4.6, f.address || ' ', 2);
  y += rows[2];
  hline(y);
  const half = w / 2;
  label(x, y, words.date);
  value(x, y + 5.4, f.date);
  vline(x + half, y, y + rows[3]);
  label(x + half, y, words.drawnBy);
  value(x + half, y + 5.4, f.drawnBy || ' ');
  y += rows[3];
  hline(y);
  const c1 = w * 0.3, c3 = w * 0.18;
  label(x, y, words.scale);
  value(x, y + 5.4, scaleLabel(scale));
  vline(x + c1, y, y + rows[4]);
  label(x + c1, y, words.sheet);
  value(x + c1, y + 5.4, fitText([f.sheetName.toLocaleUpperCase('sv-SE'), f.page].filter(Boolean).join(' '), w - c1 - c3 - 2.4, 2.2));
  vline(x + w - c3, y, y + rows[4]);
  label(x + w - c3, y, words.rev);
  value(x + w - c3, y + 5.4, f.rev);
  return { items, top };
}

/** Alternating black and white metres, the longest round length that fits. */
function scaleBar(x: number, y: number, maxW: number, scale: number, words: SheetWords): DItem[] {
  const metres = [10, 5, 4, 2, 1, 0.5].find((m) => paperMm(m * 1000, scale) <= maxW) ?? 0.5;
  const len = paperMm(metres * 1000, scale);
  const parts = metres >= 4 ? metres : metres >= 1 ? metres * 2 : 5;
  const step = len / parts;
  const items: DItem[] = [];
  for (let i = 0; i < parts; i++) {
    items.push({ k: 'path', segs: rectSegs(x + i * step, y, step, 1.6), fill: i % 2 === 0 ? INK.ink : INK.paper, stroke: INK.ink, width: PEN.hair });
  }
  items.push({ k: 'text', x, y: y + 4, text: '0', size: 1.6, anchor: 'middle', color: INK.ink });
  items.push({ k: 'text', x: x + len, y: y + 4, text: words.metres(metres), size: 1.6, anchor: 'middle', color: INK.ink });
  items.push({ k: 'text', x, y: y - 2.4, text: scaleLabel(scale), size: 1.8, anchor: 'start', color: INK.ink });
  return items;
}

/** A circle with the arrow pointing up the sheet: screen up is north in the planner. */
function northArrow(cx: number, cy: number, n: string): DItem[] {
  const r = 4;
  return [
    stroke(circleSegs(cx, cy, r), 'hair'),
    { k: 'path', segs: polySegs([{ x: cx, y: cy - r - 1.5 }, { x: cx + 1.6, y: cy + r * 0.6 }, { x: cx, y: cy + r * 0.2 }]), fill: INK.ink },
    { k: 'path', segs: polySegs([{ x: cx, y: cy - r - 1.5 }, { x: cx - 1.6, y: cy + r * 0.6 }, { x: cx, y: cy + r * 0.2 }]), fill: INK.paper, stroke: INK.ink, width: PEN.hair },
    { k: 'text', x: cx, y: cy - r - 3.6, text: n, size: 2, anchor: 'middle', color: INK.ink, bold: true },
  ];
}

/** The scale the views fit at, most detailed first; the last one when none does. */
export function fittingScale(build: (scale: number) => SheetPage, scales: readonly number[] = SCALES): SheetPage {
  let page: SheetPage | null = null;
  for (const s of scales) {
    page = build(s);
    if (page.fits) return page;
  }
  return page!;
}
