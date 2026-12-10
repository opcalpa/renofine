/**
 * En meny, skriven en gång (dom 3 dec § 1.3): one list of rows per sort of thing, drawn by the plan, the wall view and
 * 3D. Red here means a view that builds its own rows again, or a row left out of a view without a reason.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUP_ORDER, KIND_NOT_IN, allRows, foldOf, menuKindOf, menuOf, type MenuKind, type MenuView } from '@/components/floormap/editor/menu/menuSpec';

const VIEWS: MenuView[] = ['plan', 'elevation', '3d'];
const KINDS: MenuKind[] = ['object', 'opening', 'wall', 'room', 'mixed'];

test('every row left out of a view says why', () => {
  for (const { kind, row } of allRows()) {
    for (const [view, why] of Object.entries(row.notIn ?? {})) assert.ok(why && why.length > 10, `${kind}.${row.id} in ${view}`);
  }
  for (const [kind, views] of Object.entries(KIND_NOT_IN)) {
    for (const [view, why] of Object.entries(views ?? {})) assert.ok(why && why.length > 10, `${kind} in ${view}`);
  }
});

test('each view lists its rows Utseende first, then in the groups’ order', () => {
  for (const kind of KINDS) {
    for (const view of VIEWS) {
      const groups = menuOf(kind, view).map((r) => GROUP_ORDER.indexOf(r.group));
      assert.deepEqual(groups, [...groups].sort((a, b) => a - b), `${kind} in ${view}`);
    }
  }
});

test('3D has the rows the decision names: Byt mot, Spara som mall, Kopiera, Slå ihop väggarna, Markera hela kedjan', () => {
  const ids = (kind: MenuKind) => menuOf(kind, '3d').map((r) => r.id);
  for (const id of ['swap', 'saveTemplate', 'copy', 'select'] as const) assert.ok(ids('object').includes(id), `object ${id}`);
  for (const id of ['swap', 'flip', 'details', 'copy'] as const) assert.ok(ids('opening').includes(id), `opening ${id}`);
  for (const id of ['mergeWalls', 'select', 'copy', 'saveTemplate', 'insertDoor', 'splitWall'] as const) assert.ok(ids('wall').includes(id), `wall ${id}`);
});

test('a view’s menu is the same list as the plan’s, less only what it says it leaves out', () => {
  for (const kind of KINDS) {
    const plan = new Set(menuOf(kind, 'plan').map((r) => r.id));
    for (const view of ['elevation', '3d'] as const) {
      if (KIND_NOT_IN[kind]?.[view]) continue;
      for (const row of allRows().filter((r) => r.kind === kind).map((r) => r.row)) {
        const shown = menuOf(kind, view).some((r) => r.id === row.id);
        assert.equal(shown, !row.notIn?.[view], `${kind}.${row.id} in ${view}`);
      }
      assert.ok(plan.size > 0);
    }
  }
});

test('the selection’s sort: one sort, or mixed', () => {
  const obj = (s: { type: string }) => s.type === 'freehand';
  assert.equal(menuKindOf([], obj), null);
  assert.equal(menuKindOf([{ type: 'wall' }, { type: 'wall' }], obj), 'wall');
  assert.equal(menuKindOf([{ type: 'freehand' }], obj), 'object');
  assert.equal(menuKindOf([{ type: 'wall' }, { type: 'opening' }], obj), 'mixed');
});

test('no view draws menu rows of its own: the three menus draw MenuRows', () => {
  for (const file of ['editor/EditorContextMenu.tsx', '3d/ObjectMenu3D.tsx', '3d/WallMenu3D.tsx']) {
    const src = readFileSync(`src/components/floormap/${file}`, 'utf8');
    assert.match(src, /<MenuRows\b/, file);
    for (const own of ["'selection.duplicate'", "'shape.delete'", 'splitWallByHand', 'PhaseMenuItems', 'similarShapeIds']) {
      assert.ok(!src.includes(own), `${file} draws ${own} itself`);
    }
  }
});

// Fakta i raden, verb i menyn (dom 10 dec): at most eight rows at a level, a fold (Sätt in ›, Bygg och ordna ›, Mer ›)
// counted as one. Rows only offered for several selected (Slå ihop) never stand together with a single thing's rows.
const SEVERAL_ONLY = new Set(['mergeRooms', 'mergeWalls', 'arrange']);
test('a menu level holds at most eight rows, a fold counted as one', () => {
  for (const kind of ['object', 'opening', 'wall'] as MenuKind[]) {
    for (const view of VIEWS) {
      const rows = menuOf(kind, view).filter((r) => !SEVERAL_ONLY.has(r.id));
      const open = rows.filter((r) => foldOf(kind, r.id) === null);
      const folds = new Set(rows.map((r) => foldOf(kind, r.id)).filter(Boolean));
      const level = open.length + folds.size;
      assert.ok(level <= 8, `${kind} in ${view}: ${level} rows at the first level (${open.map((r) => r.id).join(', ')} + ${[...folds].join(', ')})`);
      for (const fold of folds) {
        const inside = rows.filter((r) => foldOf(kind, r.id) === fold).length;
        assert.ok(inside <= 8, `${kind} in ${view}: ${inside} rows under ${fold}`);
      }
    }
  }
});
