/**
 * Offertens "Antal ur ritningen" (takeoff-from-the-drawing step 4): what the
 * planner wrote to a rooms row (`dimensions.takeoff`, roomTableSync) as quote
 * rows — floor, wall, the tiled part of the wall and skirting in m² and m, and each object sort counted on
 * the drawing in st (Dubbeluttag 6 st). The à-pris comes from the firm's price
 * list when it has the sort, otherwise the row has none (never 0 kr made up).
 *
 * Pure: the rooms row and the price list in, rows out.
 */
import { priceOf, type PriceIndex, type WorkKey } from "./priceListCore";

export interface RoomQuantity {
  value: number;
  unit: "m2" | "m" | "st";
  /** The firm's price for this work (prislistan), ex moms; null when it has none. */
  unitPriceExVat: number | null;
  /** What the row is ("Dubbeluttag", "Golv"): fills an empty description. */
  label?: string;
}

/** What the planner wrote to `dimensions.takeoff`. */
interface DrawnTakeoff {
  floor_sqm?: number;
  wall_net_sqm?: number;
  skirting_m?: number;
  tile_sqm?: number;
  tile_height_mm?: number | null;
  objects?: { def: string; name_key: string; name: string; count: number }[];
}

export interface DrawnQuantity extends RoomQuantity {
  /** Stable key for the chip: floor, wall, skirting, or the object definition id. */
  key: string;
  label: string;
  kind: "work" | "object";
}

type Translate = (key: string, fallback: string, vars?: Record<string, string>) => string;

export function drawnQuantities(dimensions: unknown, index: PriceIndex, t: Translate): DrawnQuantity[] {
  const takeoff = (dimensions && typeof dimensions === "object" ? (dimensions as { takeoff?: DrawnTakeoff }).takeoff : undefined) ?? undefined;
  if (!takeoff) return [];
  const work: { key: string; work: WorkKey; label: string; value: unknown; unit: "m2" | "m" }[] = [
    { key: "floor", work: "floor_sqm", label: t("quotes.roomQty.floor", "Golv"), value: takeoff.floor_sqm, unit: "m2" },
    { key: "wall", work: "wall_sqm", label: t("quotes.roomQty.wall", "Vägg"), value: takeoff.wall_net_sqm, unit: "m2" },
    {
      key: "tile",
      work: "tile_sqm",
      label: typeof takeoff.tile_height_mm === "number"
        ? t("quotes.roomQty.tileTo", "Kakel till {{height}} mm", { height: takeoff.tile_height_mm.toLocaleString("sv-SE") })
        : t("quotes.roomQty.tile", "Kakel"),
      value: takeoff.tile_sqm,
      unit: "m2",
    },
    { key: "skirting", work: "skirting_m", label: t("quotes.roomQty.skirting", "List"), value: takeoff.skirting_m, unit: "m" },
  ];
  const out: DrawnQuantity[] = [];
  for (const w of work) {
    if (typeof w.value === "number" && w.value > 0) {
      out.push({ key: w.key, kind: "work", label: w.label, value: w.value, unit: w.unit, unitPriceExVat: priceOf(index, "work", w.work) });
    }
  }
  for (const o of Array.isArray(takeoff.objects) ? takeoff.objects : []) {
    if (!o || typeof o.def !== "string" || !(o.count > 0)) continue;
    out.push({ key: o.def, kind: "object", label: t(o.name_key, o.name), value: o.count, unit: "st", unitPriceExVat: priceOf(index, "object", o.def) });
  }
  return out;
}
