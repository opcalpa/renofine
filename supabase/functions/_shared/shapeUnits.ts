/**
 * The units a floor_map_shapes row is written in, and the way back to the editor's world units.
 *
 * Version 1 rows hold world units (1 = 10 mm: the editor's scale has never been set, see
 * editor/core/units.ts). Version 2 rows hold millimetres. Every reader turns a row into world
 * units with `shapeDataInWorld` before it looks at the geometry, so the save can switch to 2
 * without any reader writing a wrong measure. Which fields are world units and which are already
 * millimetres: docs/enheter-mm-inventering-2026-10-21.md.
 *
 * TWIN: src/lib/shapeUnits.ts (the editor's loader and save). Change both;
 * tests/unit/shapeUnits.test.ts checks they agree.
 */

export const MM_PER_WORLD = 10;
export const WORLD_SCHEMA = 1;
export const MM_SCHEMA = 2;

type Data = Record<string, unknown>;

const mapNumbers = (v: unknown, fn: (n: number) => number): unknown => {
  if (typeof v === 'number') return fn(v);
  if (Array.isArray(v)) return v.map((x) => mapNumbers(x, fn));
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Data).map(([k, x]) => [k, mapNumbers(x, fn)]));
  }
  return v;
};

/** Every world-unit field of a shape (or of its shape_data) through `fn`; millimetre fields untouched. */
function mapWorldFields<T extends Data>(data: T, fn: (n: number) => number): T {
  const out: Data = { ...data };
  // Every number in the geometry is a position or a length: x1..y2, left/top/width/height,
  // cx/cy/radius, points[], bezier start/control/end. `points` is the row's legacy copy of it.
  for (const key of ['coordinates', 'points']) {
    if (key in out) out[key] = mapNumbers(out[key], fn);
  }
  if (Array.isArray(out.floorZones)) {
    out.floorZones = out.floorZones.map((z) =>
      z && typeof z === 'object' ? { ...(z as Data), points: mapNumbers((z as Data).points, fn) } : z,
    );
  }
  if (typeof out.fontSize === 'number') out.fontSize = fn(out.fontSize);
  if (out.metadata && typeof out.metadata === 'object') {
    const metadata: Data = { ...(out.metadata as Data) };
    for (const key of ['placementX', 'placementY']) {
      if (typeof metadata[key] === 'number') metadata[key] = fn(metadata[key] as number);
    }
    out.metadata = metadata;
  }
  return out as T;
}

/** A row's shape_data in world units, whatever version it was written in. */
export function shapeDataInWorld<T extends Data>(data: T, version: number | null | undefined): T {
  return (version ?? WORLD_SCHEMA) >= MM_SCHEMA ? mapWorldFields(data, (n) => n / MM_PER_WORLD) : data;
}

/** Millimetres are stored to a ten-thousandth: a row saved again comes back the same number, not one ulp off. */
const MM_DECIMALS = 1e4;

/** World units to millimetres, for a row written as version 2. */
export function shapeDataInMm<T extends Data>(data: T): T {
  return mapWorldFields(data, (n) => Math.round(n * MM_PER_WORLD * MM_DECIMALS) / MM_DECIMALS);
}

/** A select's rows with shape_data in world units: `.select("…, shape_data, schema_version").then(inWorldUnits)`. */
export function inWorldUnits<R extends { shape_data: unknown; schema_version?: number | null }, Res extends { data: R[] | null }>(
  res: Res,
): Res {
  return {
    ...res,
    data:
      res.data?.map((row) => ({
        ...row,
        shape_data:
          row.shape_data && typeof row.shape_data === 'object'
            ? shapeDataInWorld(row.shape_data as Data, row.schema_version)
            : row.shape_data,
      })) ?? null,
  };
}
