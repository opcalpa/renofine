/**
 * The worktops in 3D, counted from the same runs as the wall view: base units
 * against one wall, turned the same way, edge to edge. Each run gets one slab
 * over the units, as deep as the deepest unit plus the front overhang, past
 * the ends by the end overhangs.
 *
 * Works in the units' own frame: `u` runs along the fronts (left to right as
 * you face them, as the wall view draws them), `n` points out of the fronts.
 */

import type { SceneObject } from './sceneObjects';
import {
  WORKTOP_OVERHANG_FRONT_MM,
  worktopColor,
  worktopLength,
  worktopRuns,
  worktopThickness,
  type WallUnit,
  type WorktopSpec,
} from '../../elevation/worktops';

export interface SceneWorktop {
  /** The base units it rests on — what Bänkskivedetaljer edits. */
  ids: string[];
  centerX: number;
  centerY: number;
  /** Underside above the floor, mm. */
  bottom: number;
  length: number;
  depth: number;
  thickness: number;
  /** Plan rotation in degrees, as the units'. */
  rotationDeg: number;
  color: string | null;
  spec?: WorktopSpec;
  /** Where one unit meets the next, mm along the slab from its centre (left negative). */
  joints: number[];
  /** How deep the units under it reach from its back edge; the rest is the front overhang. */
  unitsDepth: number;
}

const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

export function sceneWorktops(objects: SceneObject[]): SceneWorktop[] {
  // Group by wall and direction; free-standing units by direction and the line their backs stand on.
  const groups = new Map<string, { rot: number; units: (WallUnit & { back: number })[] }>();
  for (const o of objects) {
    const rot = norm(o.rotationDeg);
    const th = (-rot * Math.PI) / 180;
    const u = { x: Math.cos(th), y: -Math.sin(th) };
    const n = { x: Math.sin(th), y: Math.cos(th) };
    const along = o.centerX * u.x + o.centerY * u.y;
    const back = o.centerX * n.x + o.centerY * n.y - o.depth / 2;
    const key = `${o.wallId ?? `free:${Math.round(back / 50)}`}:${rot}`;
    const g = groups.get(key) ?? { rot, units: [] };
    g.units.push({
      id: o.id,
      leftMM: along - o.width / 2,
      widthMM: o.width,
      bottomMM: o.bottom,
      heightMM: o.height,
      depthMM: o.depth,
      spec: o.spec,
      worktop: o.worktop,
      back,
    });
    groups.set(key, g);
  }

  const out: SceneWorktop[] = [];
  for (const { rot, units } of groups.values()) {
    const th = (-rot * Math.PI) / 180;
    const u = { x: Math.cos(th), y: -Math.sin(th) };
    const n = { x: Math.sin(th), y: Math.cos(th) };
    for (const run of worktopRuns(units)) {
      const backs = units.filter((x) => x.id && run.ids.includes(x.id)).map((x) => x.back);
      const back = Math.min(...backs);
      const depth = run.depthMM + (run.spec?.overhangFrontMM ?? WORKTOP_OVERHANG_FRONT_MM);
      const length = worktopLength(run);
      const alongMid = run.leftMM - (run.spec?.overhangLeftMM ?? 0) + length / 2;
      const outMid = back + depth / 2;
      const runUnits = units.filter((x) => x.id && run.ids.includes(x.id)).sort((a, b) => a.leftMM - b.leftMM);
      const joints = runUnits.slice(1).map((x) => x.leftMM - alongMid);
      out.push({
        ids: run.ids,
        centerX: u.x * alongMid + n.x * outMid,
        centerY: u.y * alongMid + n.y * outMid,
        bottom: run.bottomMM,
        length,
        depth,
        thickness: worktopThickness(run.spec),
        rotationDeg: rot,
        color: worktopColor(run.spec),
        spec: run.spec,
        joints,
        unitsDepth: run.depthMM,
      });
    }
  }
  return out;
}
