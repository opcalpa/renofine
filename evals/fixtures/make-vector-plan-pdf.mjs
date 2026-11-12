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
 * HALL 6620×1800 = 11.9 m², BAD 2400×3000 = 7.2 m² (door from KÖK).
 * A 1800 mm window in SOVRUM's north wall, drawn as CAD draws one: two glass
 * lines inside the wall band and a jamb line across the wall at each end.
 * Fixtures, each one closed rectangle: a 2000×600 wardrobe against HALL's
 * south wall, a 1600×700 bathtub against BAD's east wall. The e2e asserts
 * against these numbers. Floor hatching: herringbone over SOVRUM, a grey tone
 * over KÖK — they land as the rooms' floors, never as walls.
 *
 * Usage: node evals/fixtures/make-vector-plan-pdf.mjs [out.pdf] [--questions]
 *
 * --questions: HALL has no name and BAD holds an 800×800 box nothing classifies
 * (a shower tray), so the import has two things to ask (import-questions-on-canvas).
 *
 * --checks: SOVRUM is labelled BASTU (14 m² for a sauna of ~4), so the plan's own check
 * has a row (importSelfCheck).
 *
 * --rev-b: the architect's next version of the same plan (twin-drawings-accumulate): BAD is
 * 300 mm wider (its east wall moved), and a new wall with an 800 mm door splits FÖRRÅD off the
 * south end of SOVRUM. Write it as vektorplan-rev-b.pdf beside vektorplan-rev-a.pdf (the plain plan).
 *
 * --no-floor: the same plan without the floor hatching, as a layout sheet of a set is drawn; with
 * vektorplan-tre-rum.pdf (its flooring sheet) it is the folder e2e's base (`vektorplan-grund.pdf`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const questions = process.argv.includes('--questions');
const checks = process.argv.includes('--checks');
const revB = process.argv.includes('--rev-b');
const noFloor = process.argv.includes('--no-floor');
/** BAD's east wall, outer and inner face: 300 mm further east in rev B. */
const EAST_OUT = revB ? 9620 : 9320;
const EAST_IN = revB ? 9500 : 9200;
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join('e2e', 'fixtures', 'vektorplan-tre-rum.pdf');

const SCALE = 50;
const PT_PER_MM = 1 / ((25.4 / 72) * SCALE);
/** Where the plan's origin (outer face corner + 60) sits on the sheet, in pt. */
const ORIGIN = { x: 300, y: 220 };
const pt = (mm, axis) => ORIGIN[axis] + mm * PT_PER_MM;

const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
const W = doc.internal.pageSize.getWidth();
const H = doc.internal.pageSize.getHeight();

// Floor hatching, the way a flooring sheet draws it, at paper size: herringbone
// staves over SOVRUM (existing parquet) and a grey tone over KÖK (new floor laid
// to match). The import must keep both out of the walls and land them as floors.
// Drawn first, under the linework, as CAD does: a tone painted over KÖK hid its
// door swing, and the import found a door nobody could see (blind review 5 Nov).
// What the patterns mean is said by a legend beside the plan; without one the
// import says only what is drawn (floorLayer.ts).
if (!noFloor) {
  doc.setLineWidth(0.2);
  const [hx0, hy0, hx1, hy1] = [pt(160, 'x'), pt(160, 'y'), pt(3460, 'x'), pt(revB ? 2600 : 3960, 'y')];
  for (let x = hx0; x + 10 < hx1; x += 7) {
    for (let y = hy0 + 7; y < hy1; y += 7) {
      doc.line(x, y, x + 6, y - 6);
      doc.line(x + 4, y - 6, x + 10, y);
    }
  }
  doc.setFillColor(128, 128, 128);
  doc.rect(pt(3780, 'x'), pt(160, 'y'), (6580 - 3780) * PT_PER_MM, (3960 - 160) * PT_PER_MM, 'F');
  doc.setLineWidth(0.5);

  // Legend: a swatch of each pattern outside the plan, its meaning beside it.
  doc.setLineWidth(0.2);
  const [lx0, ly0, lx1, ly1] = [pt(11000, 'x'), pt(600, 'y'), pt(12000, 'x'), pt(1200, 'y')];
  for (let x = lx0; x + 10 < lx1; x += 7) {
    for (let y = ly0 + 7; y < ly1; y += 7) {
      doc.line(x, y, x + 6, y - 6);
      doc.line(x + 4, y - 6, x + 10, y);
    }
  }
  doc.setFillColor(128, 128, 128);
  doc.rect(pt(11000, 'x'), pt(1600, 'y'), 1000 * PT_PER_MM, 600 * PT_PER_MM, 'F');
  doc.setLineWidth(0.25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Befintlig parkett, slipas och lackas', pt(12200, 'x'), pt(950, 'y'));
  doc.text('Nytt golv, matchar befintligt', pt(12200, 'x'), pt(1950, 'y'));
}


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

const DOOR_BAD = [1200, 2100];
/** A vertical face from y0 to y1 at x, broken at each [a, b] gap. */
const vFace = (x, y0, y1, gaps = []) => {
  let y = y0;
  for (const [a, b] of gaps) {
    line(x, y, x, a);
    y = b;
  }
  line(x, y, x, y1);
};

// Outer faces. BAD sticks out east of KÖK (x 6800–9320, y -60–3180).
line(-60, -60, EAST_OUT, -60);
line(-60, -60, -60, 6100);
line(EAST_OUT, -60, EAST_OUT, 3180);
line(6800, 3180, EAST_OUT, 3180);
line(6800, 3180, 6800, 6100);
hFace(6100, -60, 6800, [DOOR_ENTRE]);

// BAD interior faces; its west face is the KÖK wall's east face, door in it.
line(6800, 60, EAST_IN, 60);
line(EAST_IN, 60, EAST_IN, 3060);
line(6800, 3060, EAST_IN, 3060);
vFace(6800, 60, 3060, [DOOR_BAD]);

// SOVRUM interior faces.
line(60, 60, 3560, 60);
line(60, 60, 60, 4060);
line(3560, 60, 3560, 4060);
hFace(4060, 60, 3560, [DOOR_SOVRUM]);

// KÖK interior faces.
line(3680, 60, 6680, 60);
line(3680, 60, 3680, 4060);
vFace(6680, 60, 4060, [DOOR_BAD]);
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
for (const y of DOOR_BAD) line(6680, y, 6800, y);

// Rev B: a new 120 mm wall across SOVRUM (faces y 2700 / 2820) with an 800 mm door, FÖRRÅD south of it.
const DOOR_FORRAD = [2400, 3200];
if (revB) {
  hFace(2700, 60, 3560, [DOOR_FORRAD]);
  hFace(2820, 60, 3560, [DOOR_FORRAD]);
  for (const x of DOOR_FORRAD) line(x, 2700, x, 2820);
}

// SOVRUM window: x 900–2700 in the north wall (faces y -60 / 60).
const WINDOW_SOVRUM = [900, 2700];
for (const y of [-20, 20]) line(WINDOW_SOVRUM[0], y, WINDOW_SOVRUM[1], y);
for (const x of WINDOW_SOVRUM) line(x, -60, x, 60);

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
// BAD: threshold on the bathroom-side face, leaf swings east into BAD.
for (let y = DOOR_BAD[0]; y < DOOR_BAD[1]; y += 100) line(6800, y, 6800, Math.min(y + 60, DOOR_BAD[1]));
swing(6800, DOOR_BAD[0], 900, 1, 1);
if (revB) {
  threshold(2820, ...DOOR_FORRAD);
  swing(DOOR_FORRAD[0], 2820, 800, 1, 1);
}

/** A fixture as one closed rectangle, the way CAD exports a block outline. */
const box = (x, y, w, h) => doc.rect(pt(x, 'x'), pt(y, 'y'), w * PT_PER_MM, h * PT_PER_MM);
box(4200, 5380, 2000, 600);
box(EAST_IN - 700, 900, 700, 1600);
if (questions) box(7400, 2250, 800, 800);

doc.setFont('helvetica', 'normal');
doc.setFontSize(9);
const label = (text, xMm, yMm) => doc.text(text, pt(xMm, 'x'), pt(yMm, 'y'), { align: 'center' });
label(checks ? 'BASTU' : 'SOVRUM', 1810, 2060);
label('KÖK', 5180, 2060);
if (!questions) label('HALL', 2000, 5200);
label('BAD', 7300, 700);
if (revB) label('FÖRRÅD', 1810, 3500);
doc.setFontSize(6);
label(revB ? '9,2 m²' : '14,0 m²', 1810, 2400);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(doc.output('arraybuffer')));
console.log(`wrote ${out}`);
