/**
 * A folder sorted by what each sheet adds (drawings-folder-builds-the-twin):
 * the base is the plainest plan of the largest family of sheets that agree,
 * a sheet of that family that carries floors or lamps is a layer on it, wall
 * views follow, and the rest is said with its reason, never laid in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newestCopy, pickBase, sheetStem, sortSheets, titleBlockMarks, type SheetReading } from '@/lib/vectorPlan/sheetRole';
import type { Line } from '@/lib/vectorPlan/register';

/** A flat's walls, mm: an outline with two inner walls, shifted on the sheet by (dx, dy). */
const flat = (dx: number, dy: number): Line[] =>
  [
    [0, 0, 9000, 0],
    [9000, 0, 9000, 6000],
    [9000, 6000, 0, 6000],
    [0, 6000, 0, 0],
    [4000, 0, 4000, 6000],
    [4000, 3500, 9000, 3500],
  ].map(([x1, y1, x2, y2]) => ({ x1: x1 + dx, y1: y1 + dy, x2: x2 + dx, y2: y2 + dy }));
/** Another home: an L of other lengths. */
const other: Line[] = [
  [0, 0, 5000, 0],
  [5000, 0, 5000, 2500],
  [5000, 2500, 2500, 2500],
  [2500, 2500, 2500, 7000],
  [2500, 7000, 0, 7000],
  [0, 7000, 0, 0],
].map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2 }));

const sheet = (name: string, extra: Partial<SheetReading>): SheetReading => ({ name, lines: 3000, words: 0, views: 0, rooms: 0, walls: [], floorAreas: 0, elSymbols: 0, ...extra });

const folder: SheetReading[] = [
  sheet('Bänkskiva.pdf', { lines: 455 }),
  sheet('Kontrollplan.pdf', { lines: 308, words: 27 }),
  sheet('Skannad.pdf', { lines: 0 }),
  sheet('Kökssoffa.png', { picture: true }),
  sheet('Bathroom.pdf', { views: 5, rooms: 6 }),
  sheet('Ceiling.pdf', { rooms: 9, walls: flat(400, -300), elSymbols: 79 }),
  sheet('Flooring.pdf', { rooms: 8, walls: flat(-200, 150), floorAreas: 12 }),
  sheet('Layout (2).pdf', { rooms: 9, walls: flat(0, 0) }),
  sheet('Layout.pdf', { rooms: 9, walls: other }),
];

test('the base is the plain plan of the family that agrees, not the one carrying lamps, not another home', () => {
  assert.equal(folder[pickBase(folder)!].name, 'Layout (2).pdf');
  assert.equal(pickBase([folder[0], folder[1], folder[4]]), null, 'no plan, no base');
});

test('each sheet gets its role and reason, the base first, then layers, then views, the rest left out', () => {
  const base = pickBase(folder)!;
  const fits = folder.map((r, i) => (i === base || !r.walls.length ? null : r.walls === other ? 0.2 : 0.99));
  const adds = folder.map((r) => ({ floorRooms: r.floorAreas ? 9 : 0, elSymbols: r.elSymbols }));
  const sorted = sortSheets(folder, base, fits, adds, true);
  const row = (name: string) => sorted.find((s) => s.name === name)!;
  assert.deepEqual(
    sorted.filter((s) => s.goesIn).map((s) => `${s.name}:${s.role}`),
    ['Layout (2).pdf:base', 'Ceiling.pdf:layer', 'Flooring.pdf:layer', 'Bathroom.pdf:views'],
  );
  assert.equal(sorted[0].role, 'base');
  assert.equal(row('Ceiling.pdf').why, 'el');
  assert.equal(row('Flooring.pdf').why, 'floor');
  assert.equal(row('Flooring.pdf').floorRooms, 9);
  assert.equal(row('Bänkskiva.pdf').role, 'detail');
  assert.equal(row('Bänkskiva.pdf').goesIn, false);
  assert.equal(row('Kontrollplan.pdf').why, 'document');
  assert.equal(row('Skannad.pdf').why, 'scan');
  assert.equal(row('Kökssoffa.png').why, 'picture');
  assert.equal(row('Layout.pdf').why, 'otherPlan');
  // Half its walls on the base and as many rooms: another version of the plan, said so.
  const fits2 = fits.map((f, i) => (folder[i].name === 'Layout.pdf' ? 0.6 : f));
  assert.equal(sortSheets(folder, base, fits2, adds, true).find((s) => s.name === 'Layout.pdf')!.why, 'otherVersion');
  assert.ok(sorted.findIndex((s) => !s.goesIn) > sorted.findIndex((s) => s.role === 'views'), 'left out last');
});

test('the same plan again with nothing new is said, not laid in; wall views without a plan wait', () => {
  const twice = [sheet('A.pdf', { rooms: 9, walls: flat(0, 0) }), sheet('A kopia.pdf', { rooms: 9, walls: flat(50, 50) })];
  const base = pickBase(twice)!;
  const sorted = sortSheets(twice, base, [null, 0.99], [null, { floorRooms: 0, elSymbols: 0 }], true);
  assert.equal(sorted.find((s) => s.name === 'A kopia.pdf')!.why, 'samePlan');
  const views = sortSheets([sheet('Kök.pdf', { views: 3 })], null, [null], [null], false);
  assert.equal(views[0].why, 'viewsNoPlan');
  assert.equal(views[0].goesIn, false);
});

test('a sheet with one wall view and no plan on it is a sheet of wall views, not a detail', () => {
  const sorted = sortSheets([sheet('Badrum.pdf', { views: 1 }), sheet('Kök.pdf', { views: 2 })], null, [null, null], [null, null], true);
  assert.deepEqual(sorted.map((s) => [s.name, s.why, s.goesIn]), [['Badrum.pdf', 'views', true], ['Kök.pdf', 'views', true]]);
});

test('two copies of one wall view sheet: only the later revision goes in, said as a new version of the other', () => {
  // Jossi's Kitchen: the file without (1) has rev A in its title block, Kitchen (1) none, so more marks there.
  const set = [
    sheet('Kitchen (1).pdf', { views: 2, titleMarks: 367, modified: 2000 }),
    sheet('Kitchen.pdf', { views: 2, titleMarks: 487, modified: 1000 }),
    sheet('WC.pdf', { views: 4 }),
  ];
  const sorted = sortSheets(set, null, [null, null, null], [null, null, null], true);
  const row = (n: string) => sorted.find((s) => s.name === n)!;
  assert.deepEqual([row('Kitchen.pdf').why, row('Kitchen.pdf').goesIn, row('Kitchen.pdf').versionOf], ['viewsNewVersion', true, 'Kitchen (1).pdf']);
  assert.deepEqual([row('Kitchen (1).pdf').why, row('Kitchen (1).pdf').goesIn, row('Kitchen (1).pdf').versionOf], ['viewsOlder', false, 'Kitchen.pdf']);
  assert.equal(row('WC.pdf').why, 'views');
  assert.equal(sheetStem('Furusundsgatan 14-Kitchen (1).pdf'), sheetStem('Furusundsgatan 14-Kitchen.pdf'));
});

test('the newest copy: more revision rows first, then the later file, then the higher download number', () => {
  assert.equal(newestCopy([{ name: 'A.pdf', titleMarks: 535 }, { name: 'A (1).pdf', titleMarks: 511 }]).name, 'A.pdf');
  // Title blocks alike (within 3 %): the later file.
  assert.equal(newestCopy([{ name: 'A.pdf', titleMarks: 500, modified: 2 }, { name: 'A (1).pdf', titleMarks: 505, modified: 1 }]).name, 'A.pdf');
  assert.equal(newestCopy([{ name: 'A.pdf' }, { name: 'A (2).pdf' }, { name: 'A (1).pdf' }]).name, 'A (2).pdf');
  const lines = { width: 1000, height: 1000, segments: [{ x1: 900, y1: 900, x2: 950, y2: 900 }, { x1: 100, y1: 900, x2: 200, y2: 900 }, { x1: 900, y1: 100, x2: 950, y2: 100 }] };
  assert.equal(titleBlockMarks(lines), 1);
});
