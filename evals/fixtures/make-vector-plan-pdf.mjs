#!/usr/bin/env node
/**
 * Build the synthetic vector floor plan the planner's "Läs väggar ur PDF" e2e
 * imports: an A3 landscape sheet at 1:50 with three rooms, drawn the way an
 * architect's CAD export draws them —
 *   - every wall as two parallel face lines 120 mm apart, capped at each door jamb
 *   - each door gap (900 mm) closed by a dashed threshold, one dash per stroke,
 *     plus a quarter-circle swing (six bezier pieces) off one jamb
 *   - room labels as real text inside each room
 *   - a thin drawing frame around the sheet
 *
 * Rooms (interior, mm): SOVRUM 3500×4000 = 14.0 m², KÖK 3000×4000 = 12.0 m²,
 * HALL 6620×1800 = 11.9 m². The e2e asserts against these numbers.
 *
 * Usage: node evals/fixtures/make-vector-plan-pdf.mjs [out.pdf]
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const out = process.argv[2] ?? path.join('e2e', 'fixtures', 'vektorplan-tre-rum.pdf');

const SCALE = 50;
const PT_PER_MM = 1 / ((25.4 / 72) * SCALE);
/** Where the plan's origin (outer face corner + 60) sits on the sheet, in pt. */
const ORIGIN = { x: 300, y: 220 };
const pt = (mm, axis) => ORIGIN[axis] + mm * PT_PER_MM;

const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
const W = doc.internal.pageSize.getWidth();
const H = doc.internal.pageSize.getHeight();

doc.setLineWidth(0.25);
// Drawing frame.
doc.rect(20, 20, W - 40, H - 40);

doc.setLineWidth(0.5);
const line = (x1, y1, x2, y2) => doc.line(pt(x1, 'x'), pt(y1, 'y'), pt(x2, 'x'), pt(y2, 'y'));

/** A horizontal face from x0 to x1 at y, broken at each [a, b] gap. */
const hFace = (y, x0, x1, gaps = []) => {
  let x = x0;
  for (const [a, b] of gaps) {
    line(x, y, a, y);
    x = b;
  }
  line(x, y, x1, y);
};

// Wall centerlines: x 0 / 3620 / 6740, y 0 / 4120 / 6040. Walls 120 mm.
const DOOR_SOVRUM = [1200, 2100];
const DOOR_KOK = [4500, 5400];
const DOOR_ENTRE = [3000, 3900];

// Outer faces.
line(-60, -60, 6800, -60);
line(-60, -60, -60, 6100);
line(6800, -60, 6800, 6100);
hFace(6100, -60, 6800, [DOOR_ENTRE]);

// SOVRUM interior faces.
line(60, 60, 3560, 60);
line(60, 60, 60, 4060);
line(3560, 60, 3560, 4060);
hFace(4060, 60, 3560, [DOOR_SOVRUM]);

// KÖK interior faces.
line(3680, 60, 6680, 60);
line(3680, 60, 3680, 4060);
line(6680, 60, 6680, 4060);
hFace(4060, 3680, 6680, [DOOR_KOK]);

// HALL interior faces.
hFace(4180, 60, 6680, [DOOR_SOVRUM, DOOR_KOK]);
line(60, 4180, 60, 5980);
line(6680, 4180, 6680, 5980);
hFace(5980, 60, 6680, [DOOR_ENTRE]);

// Jamb caps across the wall at every door edge.
for (const [a, b] of [DOOR_SOVRUM, DOOR_KOK]) {
  line(a, 4060, a, 4180);
  line(b, 4060, b, 4180);
}
for (const x of DOOR_ENTRE) line(x, 5980, x, 6100);

/** Dashed threshold: 60 mm dashes, 40 mm gaps, each its own stroke. */
const threshold = (y, a, b) => {
  for (let x = a; x < b; x += 100) line(x, y, Math.min(x + 60, b), y);
};

/**
 * Quarter-circle swing off the hinge, radius = door width, as six bezier pieces
 * (CAD exports split arcs; each piece ends on the circle).
 */
const swing = (hx, hy, r, dirX, dirY) => {
  const pieces = 6;
  const step = Math.PI / 2 / pieces;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (t) => ({ x: hx + dirX * r * Math.cos(t), y: hy + dirY * r * Math.sin(t) });
  const tangent = (t) => ({ x: -dirX * r * Math.sin(t), y: dirY * r * Math.cos(t) });
  const segs = [];
  let prev = at(0);
  for (let i = 1; i <= pieces; i++) {
    const t0 = (i - 1) * step, t1 = i * step;
    const p1 = at(t1), d0 = tangent(t0), d1 = tangent(t1);
    const c1 = { x: prev.x + d0.x * k, y: prev.y + d0.y * k };
    const c2 = { x: p1.x - d1.x * k, y: p1.y - d1.y * k };
    // jsPDF lines(): bezier entries are relative to the previous point.
    segs.push([
      (c1.x - prev.x) * PT_PER_MM, (c1.y - prev.y) * PT_PER_MM,
      (c2.x - prev.x) * PT_PER_MM, (c2.y - prev.y) * PT_PER_MM,
      (p1.x - prev.x) * PT_PER_MM, (p1.y - prev.y) * PT_PER_MM,
    ]);
    prev = p1;
  }
  const start = at(0);
  doc.lines(segs, pt(start.x, 'x'), pt(start.y, 'y'), [1, 1], 'S', false);
};

// SOVRUM: threshold on the room-side face, leaf swings up into the bedroom.
threshold(4060, ...DOOR_SOVRUM);
swing(DOOR_SOVRUM[0], 4060, 900, 1, -1);
// KÖK: same, hinged on the right jamb.
threshold(4060, ...DOOR_KOK);
swing(DOOR_KOK[1], 4060, 900, -1, -1);
// Entrance: threshold on the hall-side face, swings into the hall.
threshold(5980, ...DOOR_ENTRE);
swing(DOOR_ENTRE[0], 5980, 900, 1, -1);

doc.setFont('helvetica', 'normal');
doc.setFontSize(9);
const label = (text, xMm, yMm) => doc.text(text, pt(xMm, 'x'), pt(yMm, 'y'), { align: 'center' });
label('SOVRUM', 1810, 2060);
label('KÖK', 5180, 2060);
label('HALL', 2000, 5200);
doc.setFontSize(6);
label('14,0 m²', 1810, 2400);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(doc.output('arraybuffer')));
console.log(`wrote ${out}`);
