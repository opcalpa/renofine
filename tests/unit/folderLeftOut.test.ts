/**
 * Mappens blad som inte kom in (drawings-folder-builds-the-twin, Öppet 21 okt): a sheet the folder
 * stopped before, or that was skipped, stands in Lager as "inte inlagt" with "Lägg in", and drops
 * off the list once a drawing of that name is on the plan. "Lägg in" hands the same file again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { layerGroups } from '@/components/floormap/editor/layers';
import { useDrawingHandoff } from '@/components/floormap/editor/state/drawingHandoff';

const wall = (id: string, importName?: string): FloorMapShape =>
  ({
    id,
    type: 'wall',
    planId: 'p',
    thicknessMM: 100,
    coordinates: { x1: 0, y1: 0, x2: 100, y2: 0 },
    metadata: importName ? { importId: `vector-import-1729580000000`, importName } : undefined,
  }) as FloorMapShape;

const leftOut = [
  { name: 'Bänkskiva.pdf', why: 'detail', what: 'en detaljritning' },
  { name: 'Kitchen.pdf', why: 'viewsNewVersion', what: 'inte inlagt', notLaidIn: true },
  { name: 'Layout (2).pdf', why: 'base', what: 'inte inlagt', notLaidIn: true },
];

test('a sheet that was to go in and did not: grey with "Lägg in"; one that went in drops off', () => {
  const rows = layerGroups([wall('w1', 'Layout (2).pdf')], 'p', [], leftOut).filter((g) => g.kind === 'leftOut');
  assert.deepEqual(
    rows.map((r) => [r.label, r.layIn ?? null]),
    [
      ['Bänkskiva', null],
      ['Kitchen', 'Kitchen.pdf'],
    ],
  );
});

test('"Lägg in" hands the folder\'s file again, on its own, still the sheet the list said it was', () => {
  const file = { name: 'Kitchen.pdf' } as File;
  const store = useDrawingHandoff.getState();
  store.queueInOrder([{ kind: 'file', file, via: 'folder_drop', folder: { n: 3, of: 5, role: 'views', why: 'viewsNewVersion' } }]);
  useDrawingHandoff.setState({ queue: [] });
  assert.equal(useDrawingHandoff.getState().layInAgain('Kitchen.pdf'), true);
  const [again] = useDrawingHandoff.getState().queue;
  assert.equal(again.kind === 'file' && again.file.name, 'Kitchen.pdf');
  assert.deepEqual([again.folder?.n, again.folder?.of, again.folder?.role], [1, 1, 'views']);
  assert.equal(useDrawingHandoff.getState().layInAgain('Okänd.pdf'), false);
});
