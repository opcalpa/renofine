/**
 * Form on a desk (Carl 17 dec: "skapa ett hörn skrivbord av ett vanligt skrivbord ... i egenskaper"): Kantig · Rund ·
 * Hörn · Snett hörn. Hörn makes it one corner desk, its return on the side nearest a corner of its wall (the right one
 * out in the room), reaching forward; back to Kantig or Rund it is as deep as its body again. One pick, one Ångra.
 * Tvärs över hörnet on a wall starts on Konsoler och två ben, unless its Ben was chosen.
 */
import type { FloorMapShape } from '../../types';
import type { DeskCorner } from '../../objectLibrary/grammar/types';
import { worldPerMm } from '../core/units';
import { deskCornerOf, wallEndInsetsMM } from './objectModel';
import { objectSize, objectSizeUpdates, roundFormUpdates } from './objectSize';
import { sofaSideAt } from './builtinCorner';

export const DESK_FORMS = ['square', 'round', 'corner', 'diag', 'across'] as const;
export type DeskForm = (typeof DESK_FORMS)[number];

/** How far the return reaches in front of the body, when Hörn is picked, mm. */
export const DESK_RETURN_MM = 800;

export function deskFormOf(shape: FloorMapShape): DeskForm {
  const l = deskCornerOf(shape.metadata?.deskCorner);
  if (l) return l.look ?? 'corner';
  return shape.metadata?.form === 'round' ? 'round' : 'square';
}

/** The end of its wall it stands nearest, to put the return there. */
function nearEnd(shape: FloorMapShape, shapes: FloorMapShape[]): 'start' | 'end' {
  const rel = shape.wallRelative;
  const wall = rel ? shapes.find((s) => s.id === rel.wallId) : undefined;
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  const width = objectSize(shape)?.width ?? 0;
  if (!rel || typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return 'end';
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  return rel.distanceFromWallStart < len - (rel.distanceFromWallStart + width) ? 'start' : 'end';
}

export function deskFormUpdates(shape: FloorMapShape, form: DeskForm, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  const size = objectSize(shape);
  if (!size?.depth) return null;
  const had = deskCornerOf(shape.metadata?.deskCorner);
  const body = had?.bodyMM ?? size.depth;
  const metadata = { ...(shape.metadata ?? {}) } as Record<string, unknown>;
  delete metadata.deskCorner;
  if (form === 'square' || form === 'round') {
    const plain = { ...shape, metadata: { ...metadata, form: undefined } } as FloorMapShape;
    const sized = had ? objectSizeUpdates(plain, { depth: body }, shapes) : null;
    const flat = { ...(sized ?? {}), metadata: { ...(sized?.metadata ?? plain.metadata) } } as Partial<FloorMapShape>;
    if (form === 'square') return flat;
    return roundFormUpdates({ ...plain, ...flat } as FloorMapShape, shapes);
  }
  const side = had?.side ?? (shape.wallRelative?.wallId ? sofaSideAt(shape, nearEnd(shape, shapes), shapes) : 'right');
  const l: DeskCorner = { side, bodyMM: body, ...(form === 'diag' || form === 'across' ? { look: form } : {}) };
  // Tvärs on a wall hangs on both walls with a leg at each end of the front, the chair's place free (Carl 17 dec);
  // never over another Ben someone chose.
  if (form === 'across' && shape.wallRelative?.wallId && !metadata.tableBase) metadata.tableBase = 'bracketsTwo';
  const next = { ...shape, metadata: { ...metadata, form: undefined, deskCorner: l } } as FloorMapShape;
  const depth = had ? size.depth : body + DESK_RETURN_MM;
  const sized = objectSizeUpdates(next, { depth }, shapes);
  return { ...(sized ?? {}), metadata: { ...(sized?.metadata ?? next.metadata), deskCorner: l } };
}

/** How near a corner its end must stand for the row at the click to offer Hörn, mm. */
const AT_CORNER_MM = 50;

/** Whether it is a desk with an end in an inside corner of its wall, or a corner desk already: the row offers its form. */
export function deskAtCorner(shape: FloorMapShape, shapes: FloorMapShape[], isDesk: boolean): boolean {
  if (!isDesk) return false;
  if (deskCornerOf(shape.metadata?.deskCorner)) return true;
  const rel = shape.wallRelative;
  const wall = rel ? shapes.find((s) => s.id === rel.wallId && s.type === 'wall') : undefined;
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  const width = objectSize(shape)?.width;
  if (!rel || !wall || !width || typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return false;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  const inset = wallEndInsetsMM(wall, shapes.filter((s) => s.type === 'wall'));
  const atStart = inset.start > 0 && Math.abs(rel.distanceFromWallStart - inset.start) <= AT_CORNER_MM;
  const atEnd = inset.end > 0 && Math.abs(len - inset.end - (rel.distanceFromWallStart + width)) <= AT_CORNER_MM;
  return atStart || atEnd;
}

/** What a press on the row's corner button makes of it: Rak → Hörn → Snett hörn → Tvärs över hörnet → Rak. */
export const nextDeskForm = (f: DeskForm): DeskForm => (f === 'corner' ? 'diag' : f === 'diag' ? 'across' : f === 'across' ? 'square' : 'corner');
