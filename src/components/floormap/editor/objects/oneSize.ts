/**
 * One size per object (docs/beslut-fable-2026-12-11-ett-matt-per-sak.md).
 *
 * A library object keeps its size in metadata (customWidthMM, customDepthMM,
 * elevationHeight, elevationBottom). On a wall, wallRelative carries a copy
 * that the wall view and the placement read. The import also left its first
 * reading as dimensions3D, which 3D read before the object's own size (Carl
 * 11 dec: the bathroom mirror moved but never changed size).
 *
 * The store runs every shape it is given through here, so the copies cannot
 * drift whoever writes: a change to one side is carried to the other, and
 * dimensions3D on a library object fills what the object lacks and is gone.
 */
import type { FloorMapShape, WallRelativePosition } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary/catalog';
import { CUSTOM_BOX, CUSTOM_DRAW_ID, OWN_FURNITURE_ID } from '../../objectLibrary/definitions/custom';

type MetaKey = 'customWidthMM' | 'customDepthMM' | 'elevationHeight' | 'elevationBottom';
type RelKey = 'width' | 'depth' | 'height' | 'elevationBottom';
type D3Key = 'width' | 'depth' | 'height';

interface Axis {
  meta: MetaKey;
  rel: RelKey;
  d3?: D3Key;
  /** When neither side was just written, which one the views already show (objectSize's order). */
  shown: 'meta' | 'rel';
}

const AXES: Axis[] = [
  { meta: 'customWidthMM', rel: 'width', d3: 'width', shown: 'meta' },
  { meta: 'customDepthMM', rel: 'depth', d3: 'depth', shown: 'meta' },
  { meta: 'elevationHeight', rel: 'height', d3: 'height', shown: 'rel' },
  { meta: 'elevationBottom', rel: 'elevationBottom', shown: 'rel' },
];

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const positive = (v: unknown): number | undefined => {
  const n = num(v);
  return n !== undefined && n > 0 ? n : undefined;
};
/** Size fields read as the views read them: a width, depth or height of 0 is "not given". */
const read = (axis: Axis, v: unknown) => (axis.meta === 'elevationBottom' ? num(v) : positive(v));

const isUnifiedObjectShape = (shape: FloorMapShape) =>
  !!shape.metadata?.isUnifiedObject && typeof shape.metadata?.unifiedObjectId === 'string';

/** The catalog's value for an axis the object has never been given (what objectSize shows; objectModel's catalogDef). */
function catalogValue(shape: FloorMapShape, axis: Axis): number | undefined {
  if (axis.shown !== 'meta') return undefined;
  const id = shape.metadata!.unifiedObjectId as string;
  const def = id === CUSTOM_DRAW_ID || id === OWN_FURNITURE_ID ? CUSTOM_BOX : getUnifiedObjectById(id);
  return def ? def.dimensions[axis.rel as 'width' | 'depth'] : undefined;
}

/** The shape with one size: the same object back when nothing needed doing. */
export function withOneSize(next: FloorMapShape, prev?: FloorMapShape): FloorMapShape {
  if (!isUnifiedObjectShape(next)) return next;
  const d3 = next.dimensions3D;
  const rel0 = next.wallRelative;
  if (!d3 && !rel0) return next;

  const meta: Record<string, unknown> = { ...next.metadata };
  const rel: WallRelativePosition | undefined = rel0 ? { ...rel0 } : undefined;
  let changed = false;

  if (d3) {
    for (const axis of AXES) {
      if (!axis.d3) continue;
      const fill = positive(d3[axis.d3]);
      if (fill !== undefined && read(axis, meta[axis.meta]) === undefined && (axis.shown === 'meta' || read(axis, rel?.[axis.rel]) === undefined)) {
        meta[axis.meta] = fill;
      }
    }
    changed = true;
  }

  if (rel) {
    const prevMeta = prev?.metadata ?? {};
    const prevRel = prev?.wallRelative;
    for (const axis of AXES) {
      const mv = read(axis, meta[axis.meta]);
      const rv = read(axis, rel[axis.rel]);
      const metaWritten = !!prev && mv !== read(axis, prevMeta[axis.meta]);
      const relWritten = !!prev && rv !== read(axis, prevRel?.[axis.rel]);
      let value: number | undefined;
      if (relWritten && !metaWritten) value = rv ?? mv;
      else if (metaWritten) value = mv ?? rv;
      else value = axis.shown === 'rel' ? (rv ?? mv) : (mv ?? rv ?? catalogValue(next, axis));
      if (value === undefined) continue;
      // A wall copy that differs from the catalog is the object's own size, written by a path that forgot the field.
      const ownedByCopy = mv === undefined && axis.shown === 'meta' && value !== catalogValue(next, axis);
      if (rv !== value) {
        (rel as unknown as Record<string, number>)[axis.rel] = value;
        changed = true;
      }
      // The object's own field is written only when it has one, when the copy was just written, or when the
      // copy holds a size of its own: an object at its catalog size keeps following the catalog.
      if (mv !== undefined ? mv !== value : (relWritten && !metaWritten) || ownedByCopy) {
        meta[axis.meta] = value;
        changed = true;
      }
    }
  }

  if (!changed) return next;
  const out: FloorMapShape = { ...next, metadata: meta as FloorMapShape['metadata'], ...(rel ? { wallRelative: rel } : {}) };
  delete out.dimensions3D;
  return out;
}

/** A whole list, against the list it replaces: shapes that are the same object are left alone. */
export function withOneSizeAll(next: FloorMapShape[], prev: FloorMapShape[] = []): FloorMapShape[] {
  const before = new Map(prev.map((s) => [s.id, s]));
  let out: FloorMapShape[] | null = null;
  next.forEach((s, i) => {
    const was = before.get(s.id);
    if (was === s) return;
    const fixed = withOneSize(s, was);
    if (fixed !== s) {
      out ??= next.slice();
      out[i] = fixed;
    }
  });
  return out ?? next;
}
