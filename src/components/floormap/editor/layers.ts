/**
 * Lager: what can be hidden on the plan, in which groups, and the one step that
 * hides or shows it (BACKLOG planner-layer-list-hide-show).
 *
 * Walls, rooms and openings ARE the plan and are never hidden. Everything else
 * (library objects, drawings under the plan, text and hand-drawn marks, room
 * boundaries) can be, one by one or a group at a time. Hidden means not drawn,
 * not clickable, not in 3D or print; it still counts in quantities and quotes.
 *
 * Object categories keep their own switch (projectSettings.hiddenObjectCategories,
 * which the sheets in "Alla lager" set); the list shows it as the category's eye.
 */

import i18n from '@/i18n/config';
import { displayRoomName } from '../utils/roomName';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { getUnifiedObjectById } from '../objectLibrary';
import { MARK_KEYS, planCategory } from './planLayers';
import { isBoundary } from '../utils/wallKind';
import { WORK_CATEGORY_LABELS } from '@/lib/workCategories';
import { execute } from './core/commands';
import { undo } from './core/executor';
import { importsOnPlan, type ImportOnPlan } from './importMerge';
import { importGave, isElevationImport } from './importRows';

export const isHideable = (s: FloorMapShape): boolean =>
  s.type === 'wall' ? isBoundary(s) : s.type !== 'room' && s.type !== 'opening';

export type LayerKind = 'category' | 'marks' | 'boundaries' | 'drawings' | 'import' | 'leftOut';

export interface LayerItem {
  id: string;
  label: string;
  hidden: boolean;
  locked: boolean;
}

export interface LayerGroup {
  key: string;
  kind: LayerKind;
  label: string;
  /** The object category this row's eye switches (kind 'category'). */
  category?: string;
  /** Import id (kind 'import'), for "Ta bort allt". */
  importId?: string;
  /** Every import the row stands for (a wall view sheet read onto several walls is one row). */
  importIds?: string[];
  /** What the drawing gave, or why a folder's sheet was left out: the row's second line. */
  what?: string;
  /** The base of the plan (sheetRole 'base'): marked. */
  base?: boolean;
  /** A folder's sheet that was to go in and has not: its file name, for "Lägg in". */
  layIn?: string;
  items: LayerItem[];
  /** Whole group off (its category switch, or every item hidden). */
  off: boolean;
  /** Some items hidden, not all. */
  mixed: boolean;
}

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

/** A thing's name in Lager (and in the clear-plan question). */
export function layerItemLabel(s: FloorMapShape): string {
  const defId = s.metadata?.unifiedObjectId;
  const def = typeof defId === 'string' ? getUnifiedObjectById(defId) : undefined;
  // A library object keeps the catalogue's name in the viewer's language unless someone renamed it.
  if (def && (!s.name?.trim() || s.name.trim() === def.name)) return t(def.nameKey, def.name);
  if (s.name?.trim()) return s.type === 'room' ? displayRoomName(s.name.trim(), t) : s.name.trim();
  if (s.type === 'image') return t('floormap.layers.drawing', 'Ritning');
  if (s.type === 'text') return (s.text ?? '').trim() || t('floormap.layers.text', 'Text');
  if (s.type === 'wall') return t('floormap.layers.boundary', 'Rumsgräns');
  return t('floormap.layers.mark', 'Markering');
}

const item = (s: FloorMapShape): LayerItem => ({ id: s.id, label: layerItemLabel(s), hidden: !!s.hidden, locked: !!s.locked });

function group(key: string, kind: LayerKind, label: string, shapes: FloorMapShape[], extra: Partial<LayerGroup> = {}): LayerGroup {
  const items = shapes.map(item).sort((a, b) => a.label.localeCompare(b.label, 'sv'));
  const hiddenCount = items.filter((i) => i.hidden).length;
  return {
    key,
    kind,
    label,
    items,
    off: items.length > 0 && hiddenCount === items.length,
    mixed: hiddenCount > 0 && hiddenCount < items.length,
    ...extra,
  };
}

/** The rows of the layer list for the current plan, in a fixed order. */
export function layerGroups(
  shapes: FloorMapShape[],
  planId: string | null,
  hiddenCategories: string[],
  leftOut: { name: string; what?: string; notLaidIn?: boolean }[] = [],
): LayerGroup[] {
  const onPlan = shapes.filter((s) => (!planId || !s.planId || s.planId === planId) && s.shapeViewMode !== 'elevation' && isHideable(s));
  const byCategory = new Map<string, FloorMapShape[]>();
  const marks: FloorMapShape[] = [];
  const boundaries: FloorMapShape[] = [];
  const drawings: FloorMapShape[] = [];
  for (const s of onPlan) {
    if (s.type === 'image') drawings.push(s);
    else if (s.type === 'wall') boundaries.push(s);
    else {
      const cat = planCategory(s);
      if (cat) byCategory.set(cat, [...(byCategory.get(cat) ?? []), s]);
      else marks.push(s);
    }
  }
  const rows: LayerGroup[] = [...byCategory.entries()]
    .map(([cat, list]) => {
      const [labelKey, fallback] = WORK_CATEGORY_LABELS[cat] ?? [`objectLibrary.categories.${cat}`, cat];
      const off = hiddenCategories.includes(cat);
      const g = group(`cat:${cat}`, 'category', t(labelKey, fallback), list, { category: cat });
      return { ...g, off: off || g.off, mixed: !off && g.mixed };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'sv'));
  if (marks.length) rows.push(group('marks', 'marks', t('floormap.layers.marks', 'Text och egna linjer'), marks));
  if (boundaries.length) rows.push(group('boundaries', 'boundaries', t('floormap.layers.boundaries', 'Rumsgränser'), boundaries));
  if (drawings.length) rows.push(group('drawings', 'drawings', t('floormap.layers.drawings', 'Ritningar under planen'), drawings));
  // A wall view sheet is read onto one wall at a time: its imports are one row, as one drawing.
  const imports: (ImportOnPlan & { also: string[] })[] = [];
  for (const imp of importsOnPlan(shapes, planId)) {
    const same = isElevationImport(imp.importId) && imp.name ? imports.find((o) => isElevationImport(o.importId) && o.name === imp.name) : undefined;
    if (same) {
      same.shapeIds.push(...imp.shapeIds);
      same.zoneRooms.push(...imp.zoneRooms);
      same.also.push(imp.importId);
    } else imports.push({ ...imp, shapeIds: [...imp.shapeIds], zoneRooms: [...imp.zoneRooms], also: [] });
  }
  // The file's name without its extension: the row is narrow, and ".pdf" tells nobody which sheet it is.
  const bare = (name: string) => name.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '');
  const nameOf = (imp: (typeof imports)[number]) => (imp.name ? bare(imp.name) : t('floormap.imports.unnamed', 'ritningen'));
  const planShapes = shapes.filter((s) => !planId || !s.planId || s.planId === planId);
  const gave = new Map(imports.map((imp) => [imp.importId, importGave(imp, planShapes)]));
  for (const imp of imports) {
    const ids = new Set(imp.shapeIds);
    const parts = onPlan.filter((s) => ids.has(s.id));
    // The same drawing imported twice: the time tells which is which (blind review 19 okt).
    const twin = imports.filter((o) => nameOf(o) === nameOf(imp)).length > 1;
    const at = twin && imp.at ? imp.at.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' }) : null;
    const label = at ? t('floormap.imports.atTime', '{{name}} kl. {{time}}', { name: nameOf(imp), time: at }) : nameOf(imp);
    const { base, what } = gave.get(imp.importId)!;
    rows.push(group(`import:${imp.importId}`, 'import', label, parts, { importId: imp.importId, importIds: [imp.importId, ...imp.also], what, base }));
  }
  // The folder's sheets that did not go in, with why: grey, after the ones that did.
  for (const row of leftOut) {
    if (imports.some((imp) => imp.name === row.name)) continue;
    rows.push({ key: `leftOut:${row.name}`, kind: 'leftOut', label: bare(row.name), items: [], off: false, mixed: false, what: row.what, layIn: row.notLaidIn ? row.name : undefined });
  }
  return rows;
}

/** Hide or show these shapes as one Ångra step. Returns how many changed. */
export function setHidden(ids: string[], hidden: boolean): number {
  const all = useFloorMapStore.getState().shapes;
  const want = new Set(ids);
  const changes = all
    .filter((s) => want.has(s.id) && isHideable(s) && !!s.hidden !== hidden)
    .map((s) => ({ id: s.id, updates: { hidden: hidden || undefined } }));
  if (changes.length === 0) return 0;
  execute('shapes.update', {
    label: hidden ? t('floormap.layers.hideStep', 'Dölj') : t('floormap.layers.showStep', 'Visa'),
    changes,
  });
  if (hidden) {
    const store = useFloorMapStore.getState();
    store.setSelectedShapeIds(store.selectedShapeIds.filter((id) => !want.has(id)));
  }
  return changes.length;
}

/** "Dölj" on the selection (bar button and Cmd+Shift+H), with a way back in the toast. */
export function hideSelection(): boolean {
  const store = useFloorMapStore.getState();
  const ids = store.shapes.filter((s) => store.selectedShapeIds.includes(s.id) && isHideable(s)).map((s) => s.id);
  const n = setHidden(ids, true);
  if (n === 0) return false;
  toast.success(t('floormap.layers.hidden', '{{count}} dolda. De finns kvar och räknas i mängder och offert.', { count: n }), {
    action: { label: t('floormap.layers.showAgain', 'Visa igen'), onClick: () => undo() },
  });
  return true;
}

/** Every hidden shape on the plan, shown again; every category switch on. */
export function showEverything(): void {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId;
  const ids = store.shapes.filter((s) => s.hidden && (!planId || !s.planId || s.planId === planId)).map((s) => s.id);
  setHidden(ids, false);
  for (const cat of store.projectSettings.hiddenObjectCategories) {
    if (cat !== 'surface' && !MARK_KEYS.includes(cat)) store.toggleObjectCategory(cat);
  }
}

/** How many things are hidden on the plan right now (shapes + whole categories). */
export function hiddenCount(shapes: FloorMapShape[], planId: string | null, hiddenCategories: string[]): number {
  const cats = new Set(hiddenCategories.filter((c) => c !== 'surface' && !MARK_KEYS.includes(c)));
  return shapes.filter((s) => {
    if (planId && s.planId && s.planId !== planId) return false;
    if (s.hidden) return true;
    const cat = cats.size ? planCategory(s) : null;
    return !!cat && cats.has(cat);
  }).length;
}
