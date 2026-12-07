/**
 * One object's front as the pictures need it (dom 7 dec): its sort, its rows and
 * which picture they are; and writing a picture to several objects as one undo step.
 */

import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { objectSize } from '../editor/objects/objectSize';
import { keepsDoors } from '../editor/objects/cabinetDefaults';
import { doorsFor, frontHeightOf, frontRowsOf, frontSortOf, type GrammarContext } from '../objectLibrary/grammar/rules';
import { presetOf, presetRows, type FrontPreset, type FrontSort } from '../objectLibrary/grammar/frontRows';
import type { FrontRow as FrontRowSpec, GrammarSpec } from '../objectLibrary/grammar/types';

const LABELS: Record<FrontPreset, string> = {
  drawers3: 'Lådor 3',
  drawers2: 'Lådor 2',
  drawerDoors: 'Låda över luckor',
  doors: 'Luckor',
  open: 'Öppet',
  door1: 'En lucka',
  doors2: 'Två luckor',
  full: 'Hel lucka',
  split: 'Delad lucka',
  drawersLow: 'Lådor nertill',
  front1: 'En front',
  front2: 'Två fronter',
};

export const frontPresetLabel = (t: (k: string, f: string) => string, p: FrontPreset) => t(`objectDetails.frontPresets.${p}`, LABELS[p]);

/** The front of one object as the pictures need it. */
export interface FrontOf {
  sort: FrontSort;
  spec: GrammarSpec;
  w: number;
  h: number;
  ctx: GrammarContext;
  frontH: number;
  rows: FrontRowSpec[];
  cols: number;
  /** The picture the rows are, or null when they are the user's own. */
  preset: FrontPreset | null;
}

export function frontOf(shape: FloorMapShape, shapes: FloorMapShape[]): FrontOf | null {
  const def = getObjectDef(shape);
  const size = objectSize(shape);
  const spec = def?.grammar;
  if (!spec || !size) return null;
  const w = size.width;
  const h = size.height ?? def.dimensions.height;
  const ctx = { ...objectGrammarContext(shape), keepsDoors: keepsDoors(shape, shapes) };
  const sort = frontSortOf(spec, { w, d: h }, ctx);
  if (!sort) return null;
  const frontH = frontHeightOf(spec, h, ctx);
  const rows = frontRowsOf(spec, { w, d: h }, ctx, frontH);
  const cols = spec.kind === 'cabinet' ? doorsFor(w, spec.doors) : 1;
  return { sort, spec, w, h, ctx, frontH, rows, cols, preset: presetOf(sort, rows, frontH, cols) };
}

/** Writes the picture's rows to every object (one undo step). */
export function pickFront(ids: string[], preset: FrontPreset, label: string) {
  transaction(label, () => {
    for (const id of ids) {
      const shapes = useFloorMapStore.getState().shapes;
      const shape = shapes.find((s) => s.id === id);
      const f = shape ? frontOf(shape, shapes) : null;
      if (!shape || !f) continue;
      execute('shape.update', { id, updates: { metadata: { ...shape.metadata, front: { rows: presetRows(preset, f.frontH) } } } });
    }
  });
}

