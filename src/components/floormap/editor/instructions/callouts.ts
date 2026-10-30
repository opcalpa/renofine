/**
 * The plan's work instructions as an architect's sheet shows them
 * (work-instructions-callout-layer, omdömesmodellen 30 okt): a note in the
 * margin, a dashed line and a dot on what it is about. Never text on top of
 * the drawing; past MAX_FREE notes the dots get numbers and the notes one list.
 *
 * One reader over where instructions are written (`instructionsOf`), one
 * layout that keeps the lines from crossing (`layoutCallouts`). Pure, so the
 * plan, the wall view and the worker's view can share it.
 */
import type { FloorMapShape } from '../../types';
import { shapeBounds } from '../geometry/bounds';
import { isHiddenOnPlan } from '../planLayers';

export interface Instruction {
  shapeId: string;
  text: string;
  /** What the note is about, over its text ("Underskåp"): a line that crosses another detail still says where it goes. */
  label?: string;
  /** World point the dot sits on: the middle of what the note is about. */
  anchor: { x: number; y: number };
}

/** Beyond this many notes the margin gets one numbered list instead (Jossi's sheets). */
export const MAX_FREE = 8;

/**
 * Every written instruction on the plan in view: an object's or an opening's own note. `hidden` is the
 * sheet's hidden categories (Visning, El-bladet): a note goes with its detail, so the electrician's
 * sheet shows the electrical notes and not the plumber's.
 */
export function instructionsOf(shapes: FloorMapShape[], planId: string | null, labelOf?: (s: FloorMapShape) => string | undefined, hidden: string[] = []): Instruction[] {
  const out: Instruction[] = [];
  for (const s of shapes) {
    const text = s.notes?.trim();
    if (!text || s.hidden || s.shapeViewMode === 'elevation' || isHiddenOnPlan(s, hidden)) continue;
    if (planId && s.planId && s.planId !== planId) continue;
    const b = shapeBounds(s);
    if (!b) continue;
    out.push({ shapeId: s.id, text, label: labelOf?.(s), anchor: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 } });
  }
  return out;
}

export interface Frame {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Placed {
  shapeId: string;
  text: string;
  label?: string;
  /** The dot, in screen px. */
  dot: { x: number; y: number };
  side: 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Set in the numbered mode: the dot's number and the list row's. */
  n?: number;
}

export interface CalloutLayout {
  mode: 'free' | 'numbered';
  placed: Placed[];
}

interface Sizes {
  boxW: number;
  lineH: number;
  padY: number;
  gap: number;
  /** Average glyph width, for the line count of a note. */
  charW: number;
}

export const SIZES: Sizes = { boxW: 184, lineH: 15, padY: 12, gap: 10, charW: 6.2 };

/** How tall a note's box is, from how many lines its text wraps to. */
export function boxHeight(text: string, s: Sizes = SIZES): number {
  const perLine = Math.max(8, Math.floor((s.boxW - 20) / s.charW));
  const lines = text.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);
  return lines * s.lineH + s.padY;
}

/** Stack boxes down one margin in the order of their dots, never overlapping, kept inside the frame. */
function stack(items: Placed[], frame: Frame, gap: number): void {
  items.sort((a, b) => a.dot.y - b.dot.y);
  let floor = frame.y0;
  for (const it of items) {
    it.y = Math.max(floor, Math.min(it.dot.y - it.h / 2, frame.y1 - it.h));
    floor = it.y + it.h + gap;
  }
  // Ran past the bottom: push back up from the bottom edge.
  let ceil = frame.y1;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.y + it.h > ceil) it.y = ceil - it.h;
    ceil = it.y - gap;
  }
}

/**
 * Where each note goes on screen. A dot left of the frame's middle gets its note in the left margin,
 * right of it in the right one; within a margin the notes keep their dots' order, so lines do not cross.
 */
export function layoutCallouts(
  items: Instruction[],
  toScreen: (p: { x: number; y: number }) => { x: number; y: number },
  frame: Frame,
  s: Sizes = SIZES,
): CalloutLayout {
  const dots = items.map((it) => ({ it, dot: toScreen(it.anchor) }));
  if (items.length > MAX_FREE) {
    // Reading order: top to bottom, then left to right, the way a list under a sheet is read.
    const ordered = [...dots].sort((a, b) => a.dot.y - b.dot.y || a.dot.x - b.dot.x);
    return {
      mode: 'numbered',
      placed: ordered.map(({ it, dot }, i) => ({
        shapeId: it.shapeId, text: it.text, label: it.label, dot, side: 'right' as const,
        x: frame.x1 - s.boxW, y: frame.y0, w: s.boxW, h: 0, n: i + 1,
      })),
    };
  }
  const mid = (frame.x0 + frame.x1) / 2;
  const placed: Placed[] = dots.map(({ it, dot }) => {
    const side = dot.x < mid ? 'left' : 'right';
    return {
      shapeId: it.shapeId, text: it.text, label: it.label, dot, side,
      x: side === 'left' ? frame.x0 : frame.x1 - s.boxW,
      y: 0, w: s.boxW, h: boxHeight(it.text, s) + (it.label ? s.lineH : 0),
    };
  });
  stack(placed.filter((p) => p.side === 'left'), frame, s.gap);
  stack(placed.filter((p) => p.side === 'right'), frame, s.gap);
  return { mode: 'free', placed };
}
