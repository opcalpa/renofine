/**
 * A stair whose storey is taller than its room (2 700 floor to floor under a 2 400 ceiling) goes on
 * up through the slab. 3D draws the room, so what rises past the ceiling is cut off there, as the
 * wall view draws it dashed (våg 4: "trappan går upp i tomma luften genom taket"). Pure, mm.
 */

interface Solid<P> {
  pts: P[];
  bottom: number;
  top: number;
}

/** The steps up to the ceiling: one past it is cut at it, one wholly above it is left out. */
export function stairSolidsBelow<P>(solids: Solid<P>[], ceilingMM: number | undefined): Solid<P>[] {
  if (ceilingMM === undefined || !(ceilingMM > 0)) return solids;
  return solids.filter((s) => s.bottom < ceilingMM).map((s) => (s.top > ceilingMM ? { ...s, top: ceilingMM } : s));
}

/** The handrail up to the ceiling: the polyline (z up) cut where it reaches it. */
export function railBelow(rail: { x: number; y: number; z: number }[], ceilingMM: number | undefined): { x: number; y: number; z: number }[] {
  if (ceilingMM === undefined || !(ceilingMM > 0)) return rail;
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < rail.length; i++) {
    const p = rail[i];
    if (p.z <= ceilingMM) {
      out.push(p);
      continue;
    }
    const q = rail[i - 1];
    if (q && q.z < ceilingMM) {
      const k = (ceilingMM - q.z) / (p.z - q.z);
      out.push({ x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k, z: ceilingMM });
    }
    break;
  }
  return out;
}
