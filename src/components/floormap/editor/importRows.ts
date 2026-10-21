/**
 * What each drawing gave the plan, for its row in Lager (BACKLOG
 * drawings-folder-builds-the-twin punkt 4, "Ritningarna" in the list that
 * exists): the base marked, a layer sheet's floors and electrical, a wall
 * view sheet's walls. Read off the shapes the import left (`importId`,
 * `metadata.sheetRole`, `metadata.floorFrom`), so a row never says more than
 * is on the plan.
 */
import i18n from '@/i18n/config';
import type { FloorMapShape } from '../types';
import { getShapeObjectCategory } from '../objectLibrary';
import type { ImportOnPlan } from './importMerge';

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

export interface ImportGave {
  base: boolean;
  /** "grunden · 9 rum, 14 väggar", "golv i 9 av 9 rum · 79 el-objekt", "väggvyer på 4 väggar". */
  what: string;
}

export const isElevationImport = (importId: string) => importId.startsWith('elevation-import');

/** One import's row text. `shapes`: what the plan holds now. */
export function importGave(imp: ImportOnPlan, shapes: FloorMapShape[]): ImportGave {
  const ids = new Set(imp.shapeIds);
  const parts = shapes.filter((s) => ids.has(s.id));
  const role = parts.find((s) => typeof s.metadata?.sheetRole === 'string')?.metadata?.sheetRole;
  const rooms = parts.filter((s) => s.type === 'room').length;
  const walls = parts.filter((s) => s.type === 'wall').length;
  const el = parts.filter((s) => getShapeObjectCategory(s) === 'electrical').length;
  const objects = parts.filter((s) => s.type !== 'room' && s.type !== 'wall' && s.type !== 'opening' && s.type !== 'image').length - el;
  // "av M rum": the rooms of the drawing those floors landed in, not every room on the plan (the demo's too).
  const floorDrawings = new Set(shapes.filter((s) => imp.floorRooms?.includes(s.id)).map((s) => s.metadata?.origin?.drawingId ?? s.metadata?.importId).filter(Boolean));
  const onPlan = shapes.filter((s) => s.type === 'room' && floorDrawings.has(s.metadata?.origin?.drawingId ?? s.metadata?.importId)).length || shapes.filter((s) => s.type === 'room').length;
  const said: string[] = [];
  if (isElevationImport(imp.importId)) {
    const hung = new Set(parts.map((s) => s.wallRelative?.wallId).filter(Boolean)).size;
    if (hung) said.push(t('floormap.imports.gaveViews', 'väggvyer på {{count}} väggar', { count: hung }));
  } else {
    if (walls || rooms) said.push(t('floormap.imports.gavePlan', '{{rooms}} rum, {{walls}} väggar', { rooms, walls }));
    const floors = imp.floorRooms?.length ?? 0;
    if (floors) said.push(t('floormap.imports.gaveFloor', 'golv i {{count}} av {{rooms}} rum', { count: floors, rooms: onPlan }));
    if (el) said.push(t('floormap.imports.gaveEl', '{{count}} el-objekt', { count: el }));
    if (objects > 0) said.push(t('floormap.imports.gaveObjects', '{{count}} inredningsdelar', { count: objects }));
  }
  // A wall view's cabinets can be the base's own modules, given the view's measures: never the base itself.
  const base = role === 'base' && !isElevationImport(imp.importId);
  if (base) said.unshift(t('floormap.imports.base', 'grunden'));
  return { base, what: said.join(' · ') };
}
