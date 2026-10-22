#!/usr/bin/env node
/**
 * Build the synthetic wall view the "Hämta kakel och skåp från en ritning" e2e
 * reads: an A3 sheet at 1:20 with one elevation, drawn the way an architect's
 * CAD export draws one —
 *   - a floor line and a ceiling line 2 700 mm above it, over the wall's
 *     3 500 mm (the SOVRUM wall of vektorplan-tre-rum.pdf), the cut walls at
 *     both ends rising floor to ceiling;
 *   - four 600 mm base cabinets, each two fronts (80–480, 480–880), and a
 *     worktop 880–900 over them;
 *   - four 600 mm wall cabinets, one front each, 1 500–2 300;
 *   - a tile grid from the floor to 1 200 mm at the right end, rows 100 mm apart.
 * The e2e asserts against these numbers.
 *
 * Usage: node evals/fixtures/make-elevation-pdf.mjs [out.pdf] [--rev-b] [--width <mm>]
 *
 * --rev-b: the same wall's next revision, with three base cabinets and three wall cabinets
 * (the right-hand pair taken out): a later view of a wall the plan already has.
 * --width 3800: the view draws the wall that long (the plan says 3 500): the wall view's length
 * question (krockfrågan) e2e reads `vaggvy-kok-langre.pdf`, made so.
 * --two: a second view, of a 2 000 mm wall, beside the first (`vaggvy-kok-tva-vyer.pdf`): a sheet of wall
 * views, two or more, as the folder sorts them (planner-folder-import, two copies of one sheet).
 */
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const revB = process.argv.includes('--rev-b');
const two = process.argv.includes('--two');
const out = process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--width') ?? path.join('e2e', 'fixtures', 'vaggvy-kok.pdf');
const N = revB ? 3 : 4;
const widthArg = process.argv.indexOf('--width');
const WALL = widthArg >= 0 ? Number(process.argv[widthArg + 1]) : 3500;
const PT_PER_MM = 1 / ((25.4 / 72) * 20);
const X0 = 200, FLOOR = 650;
const x = (mm) => X0 + mm * PT_PER_MM;
const y = (mm) => FLOOR - mm * PT_PER_MM;

const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
doc.setLineWidth(0.25);
doc.rect(20, 20, W - 40, H - 40);
doc.setLineWidth(0.5);
const line = (x1, y1, x2, y2) => doc.line(x(x1), y(y1), x(x2), y(y2));
const box = (l, b, r, t) => doc.rect(x(l), y(t), (r - l) * PT_PER_MM, (t - b) * PT_PER_MM);

const drawView = (dx, WALL) => {
  const lineAt = (x1, y1, x2, y2) => line(x1 + dx, y1, x2 + dx, y2);
  const boxAt = (l, b, r, t) => box(l + dx, b, r + dx, t);
  // Floor (a little past the walls) and ceiling, cut walls 150 mm thick at both ends.
  doc.setLineWidth(0.5);
  lineAt(-300, 0, WALL + 300, 0);
  lineAt(0, 2700, WALL, 2700);
  for (const w of [0, WALL]) lineAt(w, 0, w, 2700);
  lineAt(-150, 0, -150, 2700);
  lineAt(WALL + 150, 0, WALL + 150, 2700);
  // Base cabinets: two fronts each, and the worktop.
  const n = Math.min(N, Math.floor(WALL / 600));
  for (let i = 0; i < n; i++) {
    boxAt(i * 600, 80, (i + 1) * 600, 480);
    boxAt(i * 600, 480, (i + 1) * 600, 880);
  }
  boxAt(0, 880, n * 600, 900);
  // Wall cabinets.
  for (let i = 0; i < n; i++) boxAt(i * 600, 1500, (i + 1) * 600, 2300);
  // Tiles behind the free end, floor to 1 200 mm.
  doc.setLineWidth(0.15);
  for (let mm = 100; mm <= 1200; mm += 100) lineAt(WALL - 1050, mm, WALL, mm);
  for (let mm = WALL - 1050; mm <= WALL; mm += 100) lineAt(mm, 0, mm, 1200);
};
drawView(0, WALL);
if (two) drawView(WALL + 900, 2000);

doc.setFont('helvetica', 'normal');
doc.setFontSize(9);
doc.text('elevation AA 1:20', x(0), y(-300));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(doc.output('arraybuffer')));
console.log(`wrote ${out}`);
