/**
 * Export som ritning (BACKLOG sheet-export-with-title-block, room-sheet): the
 * sheet is drawn in scale, so a length on paper is the plan's length divided
 * by the scale (1:50 ⇒ 1 000 mm = 20 mm), the title block carries its fields,
 * and the room sheet has a view per wall, the plan and the ceiling plan.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TFunction } from 'i18next';
import type { FloorMapShape } from '@/components/floormap/types';
import { buildDrawingSheet } from '@/components/floormap/editor/export/sheetSpec';
import { composeSheet, paperMm, PAPER, type SheetWords } from '@/components/floormap/editor/export/sheetLayout';
import { lineSegs, segsBounds, stroke, svgPathSegs, arcSegs, type DItem, type DText } from '@/components/floormap/editor/export/drawing';
import { buildObjectShape } from '@/components/floormap/editor/objects/objectModel';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import { buildWallViews } from '@/components/floormap/editor/export/wallView';
import { pdfFileName } from '@/components/floormap/editor/export/sheetPdf';

const t = ((key: string, fallback?: unknown, opts?: Record<string, unknown>) => {
  let s = typeof fallback === 'string' ? fallback : key;
  const vars = (typeof fallback === 'object' ? fallback : opts) as Record<string, unknown> | undefined;
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{{${k}}}`, String(v));
  return s;
}) as unknown as TFunction;

const PPM = 0.1;
const W = (mm: number) => mm * PPM;
const words: SheetWords = {
  notesTitle: 'Noter', legendTitle: 'Teckenförklaring', project: 'Projekt', address: 'Adress', drawnBy: 'Ritad av',
  date: 'Datum', rev: 'Rev', scale: 'Skala', sheet: 'Blad', north: 'N', metres: (n) => `${n} m`,
};
const title = { project: 'Furusundsgatan 14', address: 'Furusundsgatan 14, Stockholm', drawnBy: 'Carl Palmquist', date: '2026-10-22', rev: 'A', revRows: [{ rev: 'A', date: '2026-10-22', text: 'Första utgåvan' }] };

const texts = (items: DItem[]): DText[] => items.flatMap((i) => (i.k === 'text' ? [i] : i.k === 'clip' ? texts(i.items) : []));

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape => ({
  id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400,
  coordinates: { x1: W(x1), y1: W(y1), x2: W(x2), y2: W(y2) },
});

/** A 2 500 × 2 000 bathroom (or a smaller WC), walls on the centre lines 100 thick, a door in the south wall, a cabinet on the north wall. */
function bathroom(X = 2500, Y = 2000): FloorMapShape[] {
  const room: FloorMapShape = {
    id: 'bath', type: 'room', planId: 'p', name: 'Badrum',
    coordinates: { points: [{ x: W(50), y: W(50) }, { x: W(X - 50), y: W(50) }, { x: W(X - 50), y: W(Y - 50) }, { x: W(50), y: W(Y - 50) }] },
  };
  const door: FloorMapShape = { id: 'd', type: 'opening', openingKind: 'door', planId: 'p', parentWallId: 's', positionOnWall: 0.5, metadata: { widthMM: 800 }, coordinates: { x: 0, y: 0 } };
  const cab = buildObjectShape(getUnifiedObjectById('base_cabinet')!, { x: W(650), y: W(350) }, 0, 'p', {
    wallId: 'n', distanceFromWallStart: 350, perpendicularOffset: 0, elevationBottom: 0, width: 600, height: 870, depth: 600,
  }, 1);
  return [wall('n', 0, 0, X, 0), wall('e', X, 0, X, Y), wall('s', X, Y, 0, Y), wall('w', 0, Y, 0, 0), room, door, cab];
}

test('1:50 ⇒ 1 000 mm in the plan is 20 mm on the paper; 1:20 ⇒ 50 mm', () => {
  assert.equal(paperMm(1000, 50), 20);
  assert.equal(paperMm(1000, 20), 50);
  // A 1 000 mm line placed on a sheet comes out 20 mm long at 1:50.
  const page = composeSheet({
    paper: 'A3', scale: 50, title: { ...title, sheetName: 'Test' }, notes: [], legend: [], words,
    views: [{ title: 'Linje', items: [stroke(lineSegs(0, 0, 1000, 0), 'heavy', { stroke: '#123456' })], bounds: { x: 0, y: 0, w: 1000, h: 1 } }],
  });
  const line = page.items.find((i) => i.k === 'path' && i.stroke === '#123456');
  assert.ok(line && line.k === 'path');
  const box = segsBounds(line.segs)!;
  assert.ok(Math.abs(box.w - 20) < 1e-9, `the line is ${box.w} mm on paper`);
});

test('the title block carries project, address, drawn by, date, rev, scale and sheet name', () => {
  const page = composeSheet({ paper: 'A4', scale: 20, title: { ...title, sheetName: 'Rumsblad Badrum' }, notes: ['Alla mått kontrolleras på plats.'], legend: [], words, views: [] });
  const all = texts(page.items).map((x) => x.text);
  for (const s of ['Furusundsgatan 14', 'Furusundsgatan 14, Stockholm', 'Carl Palmquist', '2026-10-22', 'A', '1:20', 'RUMSBLAD BADRUM', 'Alla mått kontrolleras på plats.']) {
    assert.ok(all.includes(s), `missing "${s}"`);
  }
  assert.deepEqual([page.w, page.h], [PAPER.A4.w, PAPER.A4.h]);
});

test('the room sheet picks the most detailed scale that fits: a small WC at 1:20, a bathroom at 1:20 or 1:25 on A3, never 1:50', () => {
  const wc = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes: bathroom(1600, 1300), planId: 'p', pxPerMm: PPM, paper: 'A3', scale: null, title, t });
  assert.equal(wc.scale, 20);
  assert.equal(wc.pages.length, 1);
  assert.ok(wc.fits);
  for (const [X, Y] of [[2000, 2000], [2500, 2000], [3200, 2600]]) {
    const bath = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes: bathroom(X, Y), planId: 'p', pxPerMm: PPM, paper: 'A3', scale: null, title, t });
    assert.ok([20, 25].includes(bath.scale), `${X} × ${Y}: 1:${bath.scale}`);
    assert.ok(bath.fits, `${X} × ${Y} fits`);
    assert.ok(bath.pages.every((p) => p.scale === bath.scale));
  }
  // Asked for 1:20 anyway: drawn, but it says it does not fit.
  const forced = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes: bathroom(), planId: 'p', pxPerMm: PPM, paper: 'A4', scale: 20, title, t });
  assert.equal(forced.fits, false);
});

test('a room too big for one page goes on two: the wall views, then the plan and the ceiling, each marked 1/2 and 2/2', () => {
  const big = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes: bathroom(3200, 2600), planId: 'p', pxPerMm: PPM, paper: 'A3', scale: 25, title, t });
  assert.equal(big.pages.length, 2);
  assert.ok(big.fits);
  const [walls, plans] = big.pages.map((p) => texts(p.items).map((x) => x.text));
  assert.equal(walls.filter((s) => s.startsWith('Vägg')).length, 4);
  assert.ok(!walls.some((s) => s.startsWith('Plan ')));
  assert.ok(plans.some((s) => s.startsWith('Plan ')) && plans.some((s) => s.startsWith('Takplan')));
  assert.ok(walls.includes('RUMSBLAD BADRUM 1/2') && plans.includes('RUMSBLAD BADRUM 2/2'), walls.join(' | '));
});

test('the room sheet: a view per wall, the plan and the ceiling plan', () => {
  const shapes = bathroom(1600, 1300);
  const page = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes, planId: 'p', pxPerMm: PPM, paper: 'A3', scale: 20, title, t });
  assert.equal(page.empty, false);
  const titles = texts(page.items).map((x) => x.text).filter((s) => s.endsWith('1:20'));
  assert.equal(titles.filter((s) => s.startsWith('Vägg')).length, 4, titles.join(' | '));
  assert.ok(titles.some((s) => s.startsWith('Plan ')));
  assert.ok(titles.some((s) => s.startsWith('Takplan')));
  // The room's inner length is written on its plan and its wall view: 1 500 between the faces.
  assert.ok(texts(page.items).some((x) => x.text.replace(/\s/g, '') === '1500'));
});

test('a wall view: the wall as long as the room, 2 400 high, the cabinet on it and its door', () => {
  const shapes = bathroom();
  const views = buildWallViews({ room: shapes.find((s) => s.id === 'bath')!, shapes, pxPerMm: PPM, scale: 20, t });
  assert.equal(views.length, 4);
  const north = views.find((v) => v.facing === 'north')!;
  assert.equal(Math.round(north.lengthMM), 2400);
  assert.equal(north.heightMM, 2400);
  // The cabinet's front sits from 0 to 870 above the floor: something is drawn at y = 2400 − 870.
  const tops = north.items.flatMap((i) => (i.k === 'path' ? [segsBounds(i.segs)!] : [])).map((b) => Math.round(b.y));
  assert.ok(tops.includes(2400 - 870), `no cabinet top at 1530: ${[...new Set(tops)].join(',')}`);
  const south = views.find((v) => v.facing === 'south')!;
  const doorTop = south.items.flatMap((i) => (i.k === 'path' ? [segsBounds(i.segs)!] : [])).some((b) => Math.round(b.w) === 800 && Math.round(b.y) === 2400 - 2100);
  assert.ok(doorTop, 'the door is 800 wide and 2 100 high in the south view');
});

test('the worktop sheet is empty without a worktop, and the plan sheets build at 1:50', () => {
  const shapes = bathroom().filter((s) => !s.metadata?.isUnifiedObject);
  assert.equal(buildDrawingSheet({ kind: 'worktop', shapes, planId: 'p', pxPerMm: PPM, paper: 'A4', scale: 20, title, t }).empty, true);
  const plan = buildDrawingSheet({ kind: 'plan', shapes, planId: 'p', pxPerMm: PPM, paper: 'A4', scale: null, title, t });
  assert.equal(plan.scale, 50);
  assert.ok(plan.fits);
});

test('svg path data: lines, relative moves and arcs end where they should', () => {
  const segs = svgPathSegs('M10,10 h20 v10 l-5,5 a5,5 0 0 1 -10,0 z');
  const last = segs[segs.length - 2];
  assert.equal(last[0], 'C');
  assert.ok(last[0] === 'C' && Math.abs(last[5] - 15) < 1e-6 && Math.abs(last[6] - 25) < 1e-6);
  const quarter = arcSegs(0, 0, 10, 10, 0, Math.PI / 2);
  const end = quarter[quarter.length - 1];
  assert.ok(end[0] === 'C' && Math.abs(end[5]) < 1e-9 && Math.abs(end[6] - 10) < 1e-9);
});

test('the PDF file name says what it is and is safe on disk', () => {
  assert.equal(pdfFileName('Rumsblad Badrum/WC', '2026-10-22'), 'Rumsblad Badrum-WC - 2026-10-22.pdf');
});

test('the plan sheet carries what Visning shows: the inside lengths, and the instructions numbered and listed (blind designer 31 okt)', () => {
  const shapes = bathroom();
  const base = { kind: 'plan' as const, shapes, planId: 'p', pxPerMm: PPM, paper: 'A3' as const, scale: 50, title, t };
  const bare = texts(buildDrawingSheet(base).items).map((x) => x.text.replace(/\s/g, ' '));
  assert.ok(!bare.includes('2 400'), 'no lengths when Mått is off');
  const notes = [{ shapeId: 'cab', text: 'Vit lack, grepplös', label: 'Underskåp', anchor: { x: W(650), y: W(350) } }];
  const page = buildDrawingSheet({ ...base, lengths: 'inside', instructions: notes });
  const all = texts(page.items).map((x) => x.text.replace(/\s/g, ' '));
  // The north wall is 2 500 on its centre line, 2 400 between the inside faces: the tumstock's figure.
  assert.ok(all.includes('2 400'), `inside length on the sheet: ${all.join(' | ')}`);
  assert.ok(!all.some((s) => s.endsWith(' mm')), 'the sheet says "Alla mått i millimeter" once, not after every figure');
  assert.ok(all.includes('1'), 'the numbered mark on the cabinet');
  assert.ok(all.includes('1  Underskåp: Vit lack, grepplös'), 'listed in the column');
  assert.ok(!all.some((s) => s.includes('den som ritat')), 'no note that does not read like a drawing sheet');
});

test('the room sheet lists only the instructions in its room', () => {
  const shapes = bathroom();
  const notes = [
    { shapeId: 'cab', text: 'Vit lack', anchor: { x: W(650), y: W(350) } },
    { shapeId: 'x', text: 'Annat rum', anchor: { x: W(9000), y: W(9000) } },
  ];
  const page = buildDrawingSheet({ kind: 'room', roomId: 'bath', shapes, planId: 'p', pxPerMm: PPM, paper: 'A3', scale: null, title, instructions: notes, t });
  const all = page.pages.flatMap((p) => texts(p.items)).map((x) => x.text);
  assert.ok(all.includes('1  Vit lack'));
  assert.ok(!all.some((s) => s.includes('Annat rum')));
});
