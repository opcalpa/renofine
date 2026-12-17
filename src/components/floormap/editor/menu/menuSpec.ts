/**
 * En meny, skriven en gång (dom 3 dec § 1.3): what the menu at a thing offers, per sort of thing, in one list that
 * the plan, the wall view and 3D all draw. A row that a view leaves out says why, so a missing row is a decision
 * someone wrote down and never an accident of which file was edited last.
 *
 * Pure data. The rows are drawn by `MenuRows`; a unit test asks that every row here has a drawing and every
 * left-out row has its reason.
 */

export type MenuView = 'plan' | 'elevation' | '3d';
export type MenuKind = 'object' | 'opening' | 'wall' | 'room' | 'mixed';

/** Utseende first (30 nov), what is done to the thing, then picking, looking, the phase, order, and last taking it away. */
export type MenuGroup = 'appearance' | 'place' | 'change' | 'select' | 'look' | 'phase' | 'copy' | 'order' | 'remove';

export const GROUP_ORDER: MenuGroup[] = ['appearance', 'place', 'change', 'select', 'look', 'phase', 'copy', 'order', 'remove'];

export type MenuRowId =
  | 'appearance'
  | 'insertDoor'
  | 'insertWindow'
  | 'mergeRooms'
  | 'mergeWalls'
  | 'details'
  | 'roomSkirting'
  | 'rotate'
  | 'flip'
  | 'swap'
  | 'boardStand'
  | 'shelfBetween'
  | 'tidyUp'
  | 'shuffleBooks'
  | 'fillToWall'
  | 'showOnly'
  | 'group'
  | 'arrange'
  | 'splitWall'
  | 'splitObject'
  | 'roundCorner'
  | 'earlier'
  | 'select'
  | 'wallView'
  | 'lookCloser'
  | 'roomViews'
  | 'roomFocus'
  | 'roomOwn'
  | 'roomPapers'
  | 'phase'
  | 'duplicate'
  | 'mirror'
  | 'hide'
  | 'copy'
  | 'saveTemplate'
  | 'rescale'
  | 'order'
  | 'delete';

export interface MenuRowSpec {
  id: MenuRowId;
  group: MenuGroup;
  /** The views this row is not in, each with why. */
  notIn?: Partial<Record<MenuView, string>>;
}

const FROM_ABOVE = 'a figure on the sheet, drawn from above (dom 3 dec § 1, undantagen)';
const BUILD_IN_HEIGHT = 'building in height: seen from the side or in 3D, never from above';
const ONLY_3D = 'the möbelvy is a filter on 3D, never a view of its own (2 dec)';
const SHEET_ORDER = 'front and back are the order on the sheet; in a view of the room things stand where they stand';
const LOOK_HERE = 'moves the 3D camera; the plan and the wall view are already straight on';

const appearance: MenuRowSpec = { id: 'appearance', group: 'appearance' };
const details: MenuRowSpec = { id: 'details', group: 'change' };
const select: MenuRowSpec = { id: 'select', group: 'select' };
const phase: MenuRowSpec = { id: 'phase', group: 'phase' };
const duplicate: MenuRowSpec = { id: 'duplicate', group: 'copy' };
const copy: MenuRowSpec = { id: 'copy', group: 'copy' };
const saveTemplate: MenuRowSpec = { id: 'saveTemplate', group: 'copy' };
const order: MenuRowSpec = {
  id: 'order',
  group: 'order',
  notIn: { elevation: SHEET_ORDER, '3d': SHEET_ORDER },
};
const remove: MenuRowSpec = { id: 'delete', group: 'remove' };
const rotate: MenuRowSpec = { id: 'rotate', group: 'change' };
const HIDE_PLAN = 'hides the thing on the sheet; the wall view and 3D show the room as it stands';
const mirror: MenuRowSpec = { id: 'mirror', group: 'change' };
const hide: MenuRowSpec = { id: 'hide', group: 'copy', notIn: { elevation: HIDE_PLAN, '3d': HIDE_PLAN } };
const arrange: MenuRowSpec = { id: 'arrange', group: 'change' };
/**
 * The selected parts' earlier states from the steps Ångra holds, and last the original of a copy, back to one alone (Carl
 * 16 dec). Shown when there are some.
 */
const earlier: MenuRowSpec = { id: 'earlier', group: 'change' };

const MENU: Record<MenuKind, MenuRowSpec[]> = {
  object: [
    appearance,
    details,
    earlier,
    rotate,
    { id: 'swap', group: 'change' },
    { id: 'fillToWall', group: 'change' },
    // A board, a rod, a bench: two pieces where there was one (Carl 11 dec). The row hides on everything else.
    { id: 'splitObject', group: 'change' },
    { id: 'boardStand', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    { id: 'shelfBetween', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    // A shelf's books (Carl 16 dec): in every view, the books show on the wall and in 3D and as a sheet in the plan.
    { id: 'tidyUp', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    // Books' covers, a new mix for all marked (Carl 17 dec); the row's shuffle icon too.
    { id: 'shuffleBooks', group: 'change' },
    {
      id: 'showOnly',
      group: 'change',
      // From the plan it opens 3D with only them (Bygg vidare på bara de här); the wall view has no such filter.
      notIn: { elevation: ONLY_3D },
    },
    { id: 'group', group: 'change' },
    arrange,
    mirror,
    select,
    phase,
    duplicate,
    copy,
    saveTemplate,
    hide,
    order,
    remove,
  ],
  opening: [details, earlier, { id: 'flip', group: 'change' }, { id: 'swap', group: 'change' }, select, phase, duplicate, copy, hide, remove],
  wall: [
    appearance,
    { id: 'insertDoor', group: 'place' },
    { id: 'insertWindow', group: 'place' },
    { id: 'mergeWalls', group: 'change' },
    details,
    earlier,
    // What belongs to the room but shows on the wall (dom 9 dec D9): the room's own row, reached from the wall.
    { id: 'roomSkirting', group: 'change' },
    rotate,
    { id: 'splitWall', group: 'change' },
    {
      id: 'roundCorner',
      group: 'change',
      notIn: { elevation: FROM_ABOVE, '3d': FROM_ABOVE },
    },
    select,
    {
      id: 'wallView',
      group: 'look',
      notIn: { elevation: 'the wall view is this view' },
    },
    {
      id: 'lookCloser',
      group: 'look',
      notIn: { plan: LOOK_HERE, elevation: LOOK_HERE },
    },
    phase,
    duplicate,
    copy,
    saveTemplate,
    hide,
    {
      id: 'rescale',
      group: 'order',
      notIn: { elevation: FROM_ABOVE, '3d': FROM_ABOVE },
    },
    order,
    remove,
  ],
  room: [
    { id: 'roomOwn', group: 'change' },
    earlier,
    { id: 'mergeRooms', group: 'change' },
    rotate,
    { id: 'roundCorner', group: 'change' },
    { id: 'roomViews', group: 'look' },
    { id: 'roomFocus', group: 'look' },
    { id: 'roomPapers', group: 'look' },
    phase,
    duplicate,
    copy,
    saveTemplate,
    { id: 'rescale', group: 'order' },
    order,
    remove,
  ],
  mixed: [earlier, arrange, rotate, select, phase, duplicate, copy, saveTemplate, order, remove],
};

/**
 * A room's menu is the plan's: a click on the floor in 3D is about its surface, and Delete on a room in 3D is not
 * built (dom 3 dec § 1). The wall view shows no floor to click.
 */
export const KIND_NOT_IN: Partial<Record<MenuKind, Partial<Record<MenuView, string>>>> = {
  room: {
    elevation: 'the wall view shows no floor',
    '3d': 'a click on the floor in 3D is about its surface (dom 3 dec § 1)',
  },
};

/**
 * Fakta i raden, verb i menyn (dom 10 dec, Carl: kör): at most eight rows at the first level; what is seldom used lies
 * one level down, under a row with › that opens on a click. A fold whose rows all turn out not to apply hides itself.
 * The folds are the same words in every menu; which rows go in them depends on the sort of thing, because what is
 * seldom done with a wall (rotate it) is often done with a cabinet.
 */
export type MenuFold = 'insert' | 'build' | 'more';
export const FOLD_ORDER: MenuFold[] = ['insert', 'build', 'more'];

const FOLD_DEFAULT: Partial<Record<MenuRowId, MenuFold>> = {
  boardStand: 'build',
  shelfBetween: 'build',
  tidyUp: 'build',
  shuffleBooks: 'build',
  showOnly: 'build',
  group: 'build',
  arrange: 'build',
  fillToWall: 'build',
  splitObject: 'build',
  mirror: 'more',
  copy: 'more',
  saveTemplate: 'more',
  hide: 'more',
  order: 'more',
  rescale: 'more',
  earlier: 'more',
};
const FOLD_BY_KIND: Partial<Record<MenuKind, Partial<Record<MenuRowId, MenuFold | null>>>> = {
  // A wall's first level (at most eight, dom 10 dec): Utseende, Detaljer, Dela väggen här, Markera ›, Ta bort and the three
  // folds. Fas and Väggvy stand in the plan's row as well.
  wall: {
    insertDoor: 'insert',
    insertWindow: 'insert',
    roomSkirting: 'build',
    roundCorner: 'build',
    order: 'build',
    rescale: 'build',
    rotate: 'more',
    wallView: 'more',
    lookCloser: 'more',
    phase: 'more',
    duplicate: 'more',
  },
  // Tidigare stands at the first level for a door or window (Carl 16 dec).
  opening: { duplicate: 'more', earlier: null },
  // Rotera stands in the object's row; Rivs or Nytt on a thing is now and then (at most eight rows, dom 10 dec).
  object: { rotate: 'more', phase: 'more' },
  // Visa bara rummet is also the eye on the room's row and Visa ▾: in the menu it waits under Mer.
  room: { roomFocus: 'more' },
};

/** The fold a row lies in for this sort of thing, or null when it stands at the first level. */
export function foldOf(kind: MenuKind, id: MenuRowId): MenuFold | null {
  const own = FOLD_BY_KIND[kind];
  if (own && id in own) return own[id] ?? null;
  return FOLD_DEFAULT[id] ?? null;
}

export function menuOf(kind: MenuKind, view: MenuView): MenuRowSpec[] {
  if (KIND_NOT_IN[kind]?.[view]) return [];
  return MENU[kind].filter((r) => !r.notIn?.[view]).sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
}

export function allRows(): { kind: MenuKind; row: MenuRowSpec }[] {
  return (Object.keys(MENU) as MenuKind[]).flatMap((kind) => MENU[kind].map((row) => ({ kind, row })));
}

type Typed = { type: string; parentWallId?: string | null };
/** The sort of thing the selection is: one sort, or mixed. A thing from the library is an object whatever its shape type. */
export function menuKindOf(selected: Typed[], isObject: (s: Typed) => boolean): MenuKind | null {
  if (!selected.length) return null;
  const kinds = new Set(
    selected.map((s) =>
      isObject(s) ? 'object' : s.type === 'opening' ? 'opening' : s.type === 'wall' ? 'wall' : s.type === 'room' ? 'room' : 'mixed',
    ),
  );
  return kinds.size === 1 ? ([...kinds][0] as MenuKind) : 'mixed';
}
