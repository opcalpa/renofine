/**
 * Rounded wall corners in 3D (rounded-corners-on-polygons step 2, the 3D
 * pass): "det ska vara en rund böj och ej kantig". The wall graph rounds a
 * corner of two walls as concentric arcs on both faces (wallCorners.ts); here
 * each wall's half of that bend becomes what the scene stands up:
 *
 * - the straight part of the wall stops where its faces start to bend (the
 *   tangent), so the boxes and the openings in them are as before;
 * - the bend itself, from the seam (the arc's middle, where the two walls'
 *   bodies meet) to the tangent, is a curved solid built from the two face
 *   arcs: front face, back face and the caps between them.
 *
 * Everything in plan millimetres, as the scene; pure.
 */

import { ShapeUtils, Vector2 } from 'three';
import type { WallGraph } from '../../editor/geometry/wallGraph';
import { faceArc, type Fillet } from '../../editor/geometry/wallCorners';

interface Pt {
  x: number;
  y: number;
}

/** A rounded corner in mm, with the two wall ends that meet in it. */
export interface BendCorner {
  ends: { wallId: string; end: 'start' | 'end' }[];
  fillet: Fillet;
}

/** One wall's half of a bend. */
export interface WallBend {
  end: 'start' | 'end';
  /** Where the straight wall starts (at the start) or stops (at the end), mm from the wall's start. */
  along: number;
  /** The face on the wall's normal side (-uy, ux) and the other one, each seam → tangent, plan mm. */
  front: Pt[];
  back: Pt[];
}

export interface BendWall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

/** The graph's rounded corners in mm (the graph works in world units, `ppm` of them per mm). */
export function bendCornersInMm(graph: Pick<WallGraph, 'fillets'>, ppm: number): BendCorner[] {
  const k = ppm > 0 ? 1 / ppm : 1;
  return [...graph.fillets].map(([junction, f]) => ({
    ends: junction.ends.map((e) => ({ wallId: e.wallId, end: e.end })),
    fillet: {
      at: { x: f.at.x * k, y: f.at.y * k },
      centre: { x: f.centre.x * k, y: f.centre.y * k },
      radius: f.radius * k,
      angle: f.angle,
      bisector: f.bisector,
    },
  }));
}

/** Each wall's bends, keyed by wall id; a wall without a rounded corner is not in the map. */
export function wallBends(walls: BendWall[], corners: BendCorner[]): Map<string, WallBend[]> {
  const byId = new Map(walls.map((w) => [w.id, w]));
  const out = new Map<string, WallBend[]>();
  for (const { ends, fillet } of corners) {
    for (const { wallId, end } of ends) {
      const w = byId.get(wallId);
      if (!w) continue;
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      if (L === 0) continue;
      const uw = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L };
      // Away from the corner, along the wall.
      const u = end === 'start' ? uw : { x: -uw.x, y: -uw.y };
      const half = w.thickness / 2;
      const tangent = fillet.radius / Math.tan(fillet.angle / 2);
      const straight = { x: fillet.at.x + u.x * tangent, y: fillet.at.y + u.y * tangent };
      const along = (straight.x - w.x1) * uw.x + (straight.y - w.y1) * uw.y;
      // faceArc's offset is along u's left normal; at the end u is reversed, so +half is the back face.
      const sharp = (offset: number) => [{ x: straight.x - u.y * offset, y: straight.y + u.x * offset }];
      const left = faceArc(fillet, u, half) ?? sharp(half);
      const right = faceArc(fillet, u, -half) ?? sharp(-half);
      const bend: WallBend = end === 'start' ? { end, along, front: left, back: right } : { end, along, front: right, back: left };
      out.set(wallId, [...(out.get(wallId) ?? []), bend]);
    }
  }
  return out;
}

/** A point in the wall's own frame: x along the wall from its middle, z across it toward the front. */
export interface LocalFrame {
  centre: Pt;
  u: Pt;
}

export function toLocal(p: Pt, f: LocalFrame): { x: number; z: number } {
  const dx = p.x - f.centre.x, dy = p.y - f.centre.y;
  return { x: dx * f.u.x + dy * f.u.y, z: -dx * f.u.y + dy * f.u.x };
}

export interface BendSurfaces {
  /** x, y, z per vertex, in the wall's local frame (y up). */
  positions: number[];
  indices: number[];
  /** 0 = the front face, 1 = the back face, 2 = the caps (top and bottom). */
  groups: { start: number; count: number; materialIndex: number }[];
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3, c: V3): V3 => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

/**
 * The bend between `bottom` and `top` as triangles: each face a strip up its
 * arc, the caps the band between the two arcs. Every triangle faces out (away
 * from the other face, up on the top, down underneath), so the bend is lit as
 * the boxes beside it are. Both arcs in the wall's local frame.
 */
export function bendSurfaces(front: { x: number; z: number }[], back: { x: number; z: number }[], bottom: number, top: number): BendSurfaces {
  const positions: number[] = [];
  const indices: number[] = [];
  const groups: BendSurfaces['groups'] = [];
  const vertex = (v: V3) => {
    positions.push(...v);
    return positions.length / 3 - 1;
  };
  const centroid = (pts: { x: number; z: number }[]) => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    z: pts.reduce((s, p) => s + p.z, 0) / pts.length,
  });
  const tri = (a: V3, b: V3, c: V3, out: V3) => {
    const n = cross(a, b, c);
    const facesOut = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0;
    const [i, j, k] = [vertex(a), vertex(b), vertex(c)];
    indices.push(...(facesOut ? [i, j, k] : [i, k, j]));
  };
  // A face shares its vertices along the arc, so its normals are smoothed round the bend.
  const strip = (pts: { x: number; z: number }[], other: { x: number; z: number }[], materialIndex: number) => {
    const start = indices.length;
    const low = pts.map((p) => vertex([p.x, bottom, p.z]));
    const high = pts.map((p) => vertex([p.x, top, p.z]));
    // Out = away from the facing stretch of the other face (its centroid can lie on the wrong side of a long arc).
    const facing = (i: number) => {
      if (other.length === 1) return other[0];
      const t = pts.length > 1 ? (i + 0.5) / (pts.length - 1) : 0;
      const k = Math.min(other.length - 2, Math.floor(t * (other.length - 1)));
      return centroid([other[k], other[k + 1]]);
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i], q = pts[i + 1];
      const away = facing(i);
      const out: V3 = [(p.x + q.x) / 2 - away.x, 0, (p.z + q.z) / 2 - away.z];
      const n = cross([p.x, bottom, p.z], [q.x, bottom, q.z], [q.x, top, q.z]);
      const facesOut = n[0] * out[0] + n[2] * out[2] >= 0;
      const quad = facesOut
        ? [low[i], low[i + 1], high[i + 1], low[i], high[i + 1], high[i]]
        : [low[i], high[i + 1], low[i + 1], low[i], high[i], high[i + 1]];
      indices.push(...quad);
    }
    if (indices.length > start) groups.push({ start, count: indices.length - start, materialIndex });
  };
  strip(front, back, 0);
  strip(back, front, 1);

  const ring = [...front, ...[...back].reverse()];
  const contour = ring.map((p) => new Vector2(p.x, p.z));
  const faces = ring.length >= 3 ? ShapeUtils.triangulateShape(contour, []) : [];
  const start = indices.length;
  for (const [i, j, k] of faces) {
    const [p, q, r] = [ring[i], ring[j], ring[k]];
    tri([p.x, top, p.z], [q.x, top, q.z], [r.x, top, r.z], [0, 1, 0]);
    tri([p.x, bottom, p.z], [q.x, bottom, q.z], [r.x, bottom, r.z], [0, -1, 0]);
  }
  if (indices.length > start) groups.push({ start, count: indices.length - start, materialIndex: 2 });
  return { positions, indices, groups };
}
