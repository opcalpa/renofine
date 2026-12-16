/**
 * "Skapa en kopia" in the plan list (Carl 16 dec: "snabbt Duplicera/Skapa kopia från Planritnings dropdown menyn,
 * likt hur man kopierar ett helt doc i google docs"). The whole drawing on a new plan in the same project: every
 * wall, door, room, thing, text and the picture under it, with fresh ids and every link between them kept.
 *
 * A copy draws, it never touches the project (sketchCopy.ts): its rooms get no row and take none by name, so
 * work, purchases, budget and quantities stay with the drawing that has them.
 */
import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape } from '../../types';
import { asSketchCopy } from './sketchCopy';
import { regroupCopies } from './regroupCopies';

/** Every string in `value` that names a copied shape, renamed to its copy (walls, hosts, openings, links in metadata). */
function remapIds<T>(value: T, idMap: Map<string, string>): T {
  if (typeof value === 'string') return (idMap.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => remapIds(v, idMap)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = remapIds(v, idMap);
    return out as T;
  }
  return value;
}

/** The plan's shapes as a new plan's: fresh ids, links kept, rooms as sketches of the rooms they were copied from. */
export function copyPlanShapes(shapes: FloorMapShape[], planId: string): FloorMapShape[] {
  const idMap = new Map(shapes.map((s) => [s.id, uuidv4()]));
  const copies = shapes.map((original) => {
    const copy = remapIds(structuredClone(original), idMap);
    copy.planId = planId;
    asSketchCopy(copy, original);
    return copy;
  });
  regroupCopies(copies);
  return copies;
}
