/**
 * Do the planner's doors open the way the drawing's arcs do? For every door
 * opening of the plan: the planner's hinge and open leaf (plannerSwing, in
 * the convention OpeningsLayer/doorLeaf draws it: 'left' = hinge at the
 * opening's start along the wall, leaf to the wall's left unless swingSide
 * says otherwise) against the hinge and leaf read off the drawing's arc.
 * A door whose arc could not be read counts as not matching.
 */
import { plannerSwing } from '../../src/lib/vectorPlan/doorSwing.ts';

export function doorsAsDrawn(plan, drawnDoors) {
  const doors = plan.openings.filter((o) => o.kind === 'door' || o.kind === 'balcony_door');
  let ok = 0;
  for (const o of doors) {
    const w = plan.walls[o.wallIndex];
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    const c = { x: w.x1 + ux * L * o.t, y: w.y1 + uy * L * o.t };
    const drawn = drawnDoors.find((d) => d.swing && Math.hypot((d.x1 + d.x2) / 2 - c.x, (d.y1 + d.y2) / 2 - c.y) < w.thicknessMm / 2 + 300);
    const s = plannerSwing(o);
    if (!drawn || !s) continue;
    const h = o.widthMm / 2;
    const hinge = s.openingDirection === 'left' ? { x: c.x - ux * h, y: c.y - uy * h } : { x: c.x + ux * h, y: c.y + uy * h };
    const side = s.swingSide === 'left' ? 1 : -1;
    const leaf = { x: hinge.x - uy * side * o.widthMm, y: hinge.y + ux * side * o.widthMm };
    const sameHinge = Math.hypot(hinge.x - drawn.swing.hinge.x, hinge.y - drawn.swing.hinge.y) < 200;
    const sameLeaf = Math.hypot(leaf.x - drawn.swing.leaf.x, leaf.y - drawn.swing.leaf.y) < 300;
    if (sameHinge && sameLeaf) ok++;
  }
  return { ok, of: doors.length };
}
