/**
 * Revision clouds on the exported sheet (BACKLOG plan-versions-and-revision-clouds,
 * sheet-export-with-title-block): when the planner shows what changed since a
 * version, the sheet that goes to the snickare carries the same clouds, so the
 * change is marked on paper. The same geometry as the planner's layer
 * (`revisionClouds`, `cloudScallops`, `goneOutlines`): a hairline scalloped
 * line around what changed, no fill, the revision letter in a small triangle
 * at its top right corner, and what is gone dashed where it stood.
 *
 * Pure. Model mm out, like the plan view it is drawn on; pens and letters in
 * paper mm, so a cloud looks the same at 1:20 and 1:100.
 */

import type { FloorMapShape } from '../../types';
import type { PlanChange } from '../versions/planDiff';
import { cloudScallops, goneOutlines, revisionClouds } from '../versions/revisionClouds';
import { isHiddenOnPlan } from '../planLayers';
import { INK, PEN, polySegs, type Box, type DItem, type Seg } from './drawing';

type Pt = { x: number; y: number };

/** What the planner's clouds show right now: the changes from one version to another (or to now). */
export interface SheetClouds {
  /** The letter in the triangles. */
  rev: string;
  /** The version the changes are counted from. */
  fromRev: string;
  before: FloorMapShape[];
  after: FloorMapShape[];
  changes: PlanChange[];
}

/** Clear of what a cloud surrounds, model mm, and never less than this on paper. */
const PAD_MM = 150;
const PAD_PAPER = 2.5;
/** One scallop's length on paper. */
const ARC_PAPER = 3.5;
/** The triangle's side on paper. */
const TRIANGLE_PAPER = 4.2;

/** A cloud's scalloped outline as path segments: each quadratic scallop as the cubic jsPDF and SVG both draw. */
export function scallopSegs(b: { minX: number; minY: number; maxX: number; maxY: number }, arc: number): Seg[] {
  const scallops = cloudScallops(b, arc);
  if (!scallops.length) return [];
  const segs: Seg[] = [['M', scallops[0][0].x, scallops[0][0].y]];
  for (const [from, c, to] of scallops) {
    segs.push(['C', from.x + (2 / 3) * (c.x - from.x), from.y + (2 / 3) * (c.y - from.y), to.x + (2 / 3) * (c.x - to.x), to.y + (2 / 3) * (c.y - to.y), to.x, to.y]);
  }
  segs.push(['Z']);
  return segs;
}

export interface CloudView {
  items: DItem[];
  /** Model mm, the clouds and their triangles; null without clouds. */
  bounds: Box | null;
}

const overlaps = (a: Box, b: Box) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

export function buildCloudView(input: {
  clouds: SheetClouds;
  /** World units per mm (the store's pixelsPerMm). */
  pxPerMm: number;
  /** Model mm per paper mm. */
  scale: number;
  /** The sheet's hidden categories: a change the sheet does not show gets no cloud. */
  hidden: string[];
  /** A room sheet's cut-out (model mm): only clouds that reach into it. */
  within?: Box;
}): CloudView {
  const { clouds, pxPerMm: ppm, scale, hidden, within } = input;
  const mm = (w: number) => w / ppm;
  const P = (p: Pt): Pt => ({ x: mm(p.x), y: mm(p.y) });
  const onSheet = clouds.changes.filter((c) => {
    const s = c.after ?? c.before;
    return !!s && !s.hidden && !isHiddenOnPlan(s, hidden);
  });
  const padWorld = Math.max(PAD_MM, PAD_PAPER * scale) * ppm;
  const items: DItem[] = [];
  let bounds: Box | null = null;
  const grow = (b: Box) => {
    if (!bounds) bounds = { ...b };
    else {
      const x = Math.min(bounds.x, b.x), y = Math.min(bounds.y, b.y);
      bounds = { x, y, w: Math.max(bounds.x + bounds.w, b.x + b.w) - x, h: Math.max(bounds.y + bounds.h, b.y + b.h) - y };
    }
  };

  for (const outline of goneOutlines(onSheet, clouds.before)) {
    const pts = outline.map(P);
    items.push({ k: 'path', segs: polySegs(pts, pts.length > 2), stroke: INK.hidden, width: PEN.hidden, dash: [1.2, 0.8] });
  }

  const arc = ARC_PAPER * scale;
  const side = TRIANGLE_PAPER * scale;
  const h = (side * Math.sqrt(3)) / 2;
  for (const cloud of revisionClouds(onSheet, clouds.before, clouds.after, padWorld)) {
    const b = { minX: mm(cloud.bounds.minX), minY: mm(cloud.bounds.minY), maxX: mm(cloud.bounds.maxX), maxY: mm(cloud.bounds.maxY) };
    const box: Box = { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY };
    if (within && !overlaps(box, within)) continue;
    const segs = scallopSegs(b, arc);
    if (!segs.length) continue;
    items.push({ k: 'path', segs, stroke: INK.ink, width: PEN.outline });
    // The triangle on the top right corner, half outside the cloud, with the letter in it.
    const tx = b.maxX, ty = b.minY;
    const tri = [{ x: tx - side / 2, y: ty + h / 3 }, { x: tx + side / 2, y: ty + h / 3 }, { x: tx, y: ty - (2 * h) / 3 }];
    items.push({ k: 'path', segs: polySegs(tri), fill: INK.paper, stroke: INK.ink, width: PEN.hair });
    items.push({ k: 'text', x: tx, y: ty + h * 0.05, text: clouds.rev, size: 1.6, anchor: 'middle', color: INK.ink, bold: true });
    grow(box);
    grow({ x: tx - side / 2, y: ty - (2 * h) / 3, w: side, h });
  }
  return { items, bounds };
}
