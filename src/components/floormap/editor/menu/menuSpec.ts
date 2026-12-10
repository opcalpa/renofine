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
  | 'fillToWall'
  | 'showOnly'
  | 'group'
  | 'arrange'
  | 'splitWall'
  | 'roundCorner'
  | 'select'
  | 'wallView'
  | 'lookCloser'
  | 'roomViews'
  | 'roomPapers'
  | 'phase'
  | 'duplicate'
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
const arrange: MenuRowSpec = { id: 'arrange', group: 'change' };

const MENU: Record<MenuKind, MenuRowSpec[]> = {
  object: [
    appearance,
    details,
    rotate,
    { id: 'swap', group: 'change' },
    { id: 'fillToWall', group: 'change' },
    { id: 'boardStand', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    { id: 'shelfBetween', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    { id: 'tidyUp', group: 'change', notIn: { plan: BUILD_IN_HEIGHT } },
    {
      id: 'showOnly',
      group: 'change',
      notIn: { plan: ONLY_3D, elevation: ONLY_3D },
    },
    { id: 'group', group: 'change' },
    arrange,
    select,
    phase,
    duplicate,
    copy,
    saveTemplate,
    order,
    remove,
  ],
  opening: [details, { id: 'flip', group: 'change' }, { id: 'swap', group: 'change' }, select, phase, duplicate, copy, remove],
  wall: [
    appearance,
    { id: 'insertDoor', group: 'place' },
    { id: 'insertWindow', group: 'place' },
    { id: 'mergeWalls', group: 'change' },
    details,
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
    {
      id: 'rescale',
      group: 'order',
      notIn: { elevation: FROM_ABOVE, '3d': FROM_ABOVE },
    },
    order,
    remove,
  ],
  room: [
    { id: 'mergeRooms', group: 'change' },
    rotate,
    { id: 'roundCorner', group: 'change' },
    { id: 'roomViews', group: 'look' },
    { id: 'roomPapers', group: 'look' },
    phase,
    duplicate,
    copy,
    saveTemplate,
    { id: 'rescale', group: 'order' },
    order,
    remove,
  ],
  mixed: [arrange, rotate, select, phase, duplicate, copy, saveTemplate, order, remove],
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
 * Two folds, the same in every menu (dom 6 dec): what builds and arranges, and the rest that is seldom used. They fold
 * out on a click, as Markera does, so the menu fits on a screen 720 px high and Ta bort stays in sight. What one does
 * with this thing most often stays open.
 */
export type MenuFold = 'build' | 'more';
export const FOLD_OF: Partial<Record<MenuRowId, MenuFold>> = {
  boardStand: 'build',
  shelfBetween: 'build',
  tidyUp: 'build',
  showOnly: 'build',
  group: 'build',
  arrange: 'build',
  copy: 'more',
  saveTemplate: 'more',
  order: 'more',
  rescale: 'more',
};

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
