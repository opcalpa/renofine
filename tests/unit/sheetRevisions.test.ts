/**
 * Exportens revisionsrad (BACKLOG sheet-export-with-title-block × plan-versions-and-revision-clouds):
 * the title block lists the plan's versions newest on top, each with what changed since the one
 * before it; a plan changed since its newest version goes out as the next letter.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import type { PlanVersion } from '@/components/floormap/editor/versions/planVersions';
import { sheetRevisions } from '@/components/floormap/editor/export/sheetRevisions';
import { composeSheet, type SheetWords } from '@/components/floormap/editor/export/sheetLayout';
import type { DItem, DText } from '@/components/floormap/editor/export/drawing';

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as FloorMapShape;
const door = (id: string, wallId: string) =>
  ({ id, type: 'opening', openingKind: 'door', planId: 'p', parentWallId: wallId, positionOnWall: 0.5, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 }, metadata: { widthMM: 900 } }) as FloorMapShape;
const box = (): FloorMapShape[] => [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
const version = (rev: string, date: string, shapes: FloorMapShape[], name = ''): PlanVersion => ({ id: rev, planId: 'p', rev, name, createdAt: `${date}T10:00:00Z`, shapes });

const sv: Record<string, [string, string]> = {
  'planVersions.change.wall.moved': ['vägg flyttad', 'väggar flyttade'],
  'planVersions.change.door.added': ['ny dörr', 'nya dörrar'],
};
const t = (key: string, o: { count: number }) => `${o.count} ${(sv[key] ?? [key, key])[o.count === 1 ? 0 : 1]}`;
const base = { today: '2026-10-22', firstIssue: 'Första utgåvan', t };

test('without versions the sheet is "A · Första utgåvan"', () => {
  const r = sheetRevisions({ ...base, versions: [], now: box() });
  assert.deepEqual(r.rows, [{ rev: 'A', date: '2026-10-22', text: 'Första utgåvan' }]);
  assert.equal(r.changedSince, null);
});

test('saved versions: newest on top, each saying what changed; the first says its name', () => {
  const a = version('A', '2026-10-01', box(), 'Till snickaren');
  const b = version('B', '2026-10-10', [...box(), door('d', 's')]);
  const r = sheetRevisions({ ...base, versions: [b, a], now: [...box(), door('d', 's')] });
  assert.deepEqual(r.rows, [
    { rev: 'B', date: '2026-10-10', text: '1 ny dörr' },
    { rev: 'A', date: '2026-10-01', text: 'Till snickaren' },
  ]);
  assert.equal(r.changedSince, null);
});

test('the plan moved on from rev A: the sheet goes out as rev B with what changed', () => {
  const a = version('A', '2026-10-01', box());
  const moved = box().map((s) => (s.id === 'e' ? wall('e', 4300, 0, 4300, 3000) : s));
  const r = sheetRevisions({ ...base, versions: [a], now: moved });
  assert.equal(r.rows[0].rev, 'B');
  assert.equal(r.rows[0].date, '2026-10-22');
  assert.match(r.rows[0].text, /vägg/);
  assert.equal(r.rows[1].text, 'Första utgåvan');
  assert.equal(r.changedSince?.rev, 'A');
});

const words: SheetWords = { notesTitle: 'Noter', legendTitle: 'Teckenförklaring', project: 'Projekt', address: 'Adress', drawnBy: 'Ritad av', date: 'Datum', rev: 'Rev', scale: 'Skala', sheet: 'Blad', north: 'N', metres: (n) => `${n} m` };
const texts = (items: DItem[]): DText[] => items.flatMap((i) => (i.k === 'text' ? [i] : i.k === 'clip' ? texts(i.items) : []));

test('the title block prints every row, newest highest, and the rev cell says the newest letter', () => {
  const revRows = [
    { rev: 'B', date: '2026-10-22', text: '1 ny dörr, 2 väggar flyttade' },
    { rev: 'A', date: '2026-10-01', text: 'Första utgåvan' },
  ];
  const page = composeSheet({ paper: 'A3', scale: 50, views: [], notes: [], legend: [], words, title: { project: 'P', address: '', drawnBy: '', date: '2026-10-22', rev: 'B', revRows, sheetName: 'Planritning' } });
  const all = texts(page.items);
  const rowB = all.find((x) => x.text === 'B · 2026-10-22 · 1 ny dörr, 2 väggar flyttade');
  const rowA = all.find((x) => x.text === 'A · 2026-10-01 · Första utgåvan');
  assert.ok(rowB && rowA, all.map((x) => x.text).join(' | '));
  assert.ok(rowB.y < rowA.y, 'newest on top');
  assert.ok(all.some((x) => x.text === 'B' && x.size === 2.2), 'the rev cell says B');
});
