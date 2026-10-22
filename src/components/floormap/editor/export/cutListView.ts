/**
 * Bänkskivans kaplista as a sheet (BACKLOG worktop-cut-list-sheet, Jossi's
 * `Bänkskiva.pdf`): each piece as its outline with length and depth, the
 * sink's and hob's cut-outs where they sit (c/c from the left end), the mixer
 * hole behind the sink, each splashback as a strip, and the material,
 * thickness and running metres written above. Read from `worktopCutList`,
 * the list Bänkskivedetaljer copies as text, so the two never differ.
 *
 * Model mm; pieces are stacked down the sheet with paper-sized gaps.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../../types';
import { resolveSceneObject } from '../../3d/utils/sceneObjects';
import { sceneWorktops, worktopCutList, type SceneWorktop, type WorktopCutList } from '../../3d/utils/sceneWorktops';
import { INK, circleSegs, itemsBounds, rectSegs, stroke, type Box, type DItem } from './drawing';
import { dimension, mmLabel } from './dimension';

export interface CutListGroup {
  list: WorktopCutList;
  material: string | null;
}

/** One cut list per worktop on the plan (the pieces of an L share one). */
export function planCutLists(shapes: FloorMapShape[], planId: string | null, ppm: number): CutListGroup[] {
  const objects = shapes.filter((s) => s.metadata?.isUnifiedObject && !s.hidden && (!planId || !s.planId || s.planId === planId));
  const resolved = objects.map((o) => resolveSceneObject(o, ppm, shapes)).filter((o): o is NonNullable<typeof o> => !!o);
  const groups = new Map<string, SceneWorktop[]>();
  for (const w of sceneWorktops(resolved)) {
    const key = [...w.groupIds].sort().join('|');
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  return [...groups.values()].map((pieces) => ({ list: worktopCutList(pieces), material: pieces[0]?.spec?.material ?? null }));
}

/** How deep a cut-out is drawn, mm: a sink's bowl, a hob's frame. */
const CUT_DEPTH = { sink: 450, hob: 490 } as const;
const MIXER_HOLE_MM = 35;

export function buildCutListView(groups: CutListGroup[], scale: number, t: TFunction): { items: DItem[]; bounds: Box } {
  const items: DItem[] = [];
  const gap = 16 * scale;
  const title = (x: number, y: number, s: string) => items.push({ k: 'text', x, y: y - 3 * scale, text: s, size: 2.4, anchor: 'start', color: INK.ink });
  let y = 0;
  groups.forEach((g, gi) => {
    const material = g.material ? t(`worktopDetails.materials.${g.material}`, g.material) : null;
    const head = [
      groups.length > 1 ? t('drawingSheet.cut.worktopN', 'Bänkskiva {{n}}', { n: gi + 1 }) : t('worktopDetails.worktop', 'Bänkskiva'),
      material,
      t('drawingSheet.cut.thickness', 'tjocklek {{mm}} mm', { mm: mmLabel(g.list.thicknessMM) }),
      t('worktopDetails.cut.total', 'Totalt {{m}} löpmeter', { m: (g.list.totalLengthMM / 1000).toLocaleString('sv-SE', { maximumFractionDigits: 2 }) }),
    ].filter(Boolean).join(' · ');
    items.push({ k: 'text', x: 0, y, text: head, size: 2.6, anchor: 'start', color: INK.ink, bold: true });
    y += 12 * scale;
    for (const p of g.list.pieces) {
      const L = p.lengthMM, D = p.depthMM;
      const holes = p.cutouts.some((c) => c.kind === 'sink');
      title(0, y, holes ? t('drawingSheet.cut.pieceWithSink', 'Bänkskiva med håltagning för diskho och blandare') : p.cutouts.length ? t('drawingSheet.cut.pieceWithHob', 'Bänkskiva med urtag för häll') : t('worktopDetails.worktop', 'Bänkskiva'));
      items.push(stroke(rectSegs(0, y, L, D), 'outline'));
      // Back edge on top, as the plan draws it: the mixer hole between the sink and the wall.
      for (const c of p.cutouts) {
        const cd = Math.min(CUT_DEPTH[c.kind], D - 120);
        const cx = c.fromLeftMM - c.widthMM / 2, cy = y + (D - cd) / 2 + 30;
        items.push(stroke(rectSegs(cx, cy, c.widthMM, cd), 'hair'));
        if (c.kind === 'sink') items.push(stroke(circleSegs(c.fromLeftMM, y + Math.max(45, (cy - y) / 2), MIXER_HOLE_MM / 2), 'hair'));
        items.push(...dimension({ x: 0, y: y + D }, { x: c.fromLeftMM, y: y + D }, -1, 13, scale, `${mmLabel(c.fromLeftMM)} c/c`));
      }
      items.push(...dimension({ x: 0, y: y + D }, { x: L, y: y + D }, -1, 6, scale));
      items.push(...dimension({ x: L, y }, { x: L, y: y + D }, 1, 6, scale));
      y += D + gap + 4 * scale;
    }
    for (const b of g.list.splashbacks) {
      title(0, y, t('drawingSheet.cut.splash', 'Stänkskiva'));
      items.push(stroke(rectSegs(0, y, b.lengthMM, b.heightMM), 'outline'));
      items.push(...dimension({ x: 0, y: y + b.heightMM }, { x: b.lengthMM, y: y + b.heightMM }, -1, 6, scale));
      items.push(...dimension({ x: b.lengthMM, y }, { x: b.lengthMM, y: y + b.heightMM }, 1, 6, scale));
      y += b.heightMM + gap + 4 * scale;
    }
    y += 6 * scale;
  });
  return { items, bounds: itemsBounds(items, scale) ?? { x: 0, y: 0, w: 1000, h: 1000 } };
}
