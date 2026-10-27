/**
 * Pure helpers for resolving wall-view instruction data (wall→room mapping,
 * per-wall finishes, wall-anchored notes) from raw floor_map_shapes rows.
 *
 * No Deno/Supabase imports — this module is shared verbatim with the e2e
 * regression test (e2e/worker-wall-resolution.spec.ts), which runs it against
 * real serialized v2 editor shapes. Keep it dependency-free.
 */

export type Point = { x: number; y: number };

export type ShapeRow = {
  id: string;
  shape_type: string;
  shape_data: Record<string, unknown> | null;
};

export type RoomPoly = { id: string; roomId: string | null; points: Point[] };

export type WallSurface = {
  wallId: string;
  roomId: string;
  material: string | null;
  treatment: string | null;
  treatmentColor: string | null;
};

export type WallNote = {
  id: string;
  wallId: string;
  roomId: string;
  text: string;
  distanceFromWallStart: number;
  elevationBottom: number;
  width: number;
  height: number;
};

/**
 * Room polygons are serialized as shape_data.points = the store's
 * PolygonCoordinates object ({ points: [...] }) — NOT a bare array. Accept
 * both forms (bare array kept for any legacy rows) and reject anything else.
 */
export function normalizeRoomPoints(shapeData: Record<string, unknown> | null): Point[] {
  const raw = shapeData?.points ?? shapeData?.coordinates;
  const candidate = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Record<string, unknown> | undefined)?.points)
      ? ((raw as Record<string, unknown>).points as unknown[])
      : [];
  return candidate.filter(
    (p): p is Point =>
      typeof (p as Point)?.x === "number" && typeof (p as Point)?.y === "number"
  );
}

function pointInPoly(pt: Point, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Map wall shape id → room id by probing perpendicularly from each wall's
 * midpoint against the assigned rooms' polygons (both sides, two distances,
 * in world units where 1 unit = 10 mm).
 */
export function resolveWallRooms(
  wallShapes: ShapeRow[],
  roomPolys: RoomPoly[],
  assignedRoomIds: string[]
): Record<string, string> {
  const assigned = roomPolys.filter(
    (r) => r.roomId && assignedRoomIds.includes(r.roomId) && r.points.length >= 3
  );
  const wallRoom: Record<string, string> = {};
  for (const s of wallShapes) {
    if (s.shape_type !== "wall") continue;
    const c = ((s.shape_data as Record<string, unknown>)?.coordinates || {}) as Record<string, number>;
    if (typeof c.x1 !== "number") continue;
    const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
    const n = { x: -(c.y2 - c.y1) / len, y: (c.x2 - c.x1) / len };
    outer: for (const dist of [12, 30]) {
      for (const side of [1, -1]) {
        const probe = { x: mid.x + n.x * dist * side, y: mid.y + n.y * dist * side };
        const hit = assigned.find((r) => pointInPoly(probe, r.points));
        if (hit?.roomId) {
          wallRoom[s.id] = hit.roomId;
          break outer;
        }
      }
    }
  }
  return wallRoom;
}

/**
 * Extract the per-wall finish instructions and wall-anchored elevation notes
 * from wall/text shape rows, keeping only walls resolved to an assigned room.
 */
export function extractWallInstructions(
  extraShapes: ShapeRow[],
  wallRoom: Record<string, string>
): { wallSurfaces: WallSurface[]; wallNotes: WallNote[] } {
  const wallSurfaces: WallSurface[] = [];
  const wallNotes: WallNote[] = [];
  for (const s of extraShapes) {
    const sd = (s.shape_data as Record<string, unknown>) || {};
    if (s.shape_type === "wall") {
      const roomId = wallRoom[s.id];
      if (!roomId) continue;
      const material = (sd.material as string) || null;
      const treatment = (sd.treatment as string) || null;
      const treatmentColor = (sd.treatmentColor as string) || null;
      if (material || treatment || treatmentColor) {
        wallSurfaces.push({ wallId: s.id, roomId, material, treatment, treatmentColor });
      }
    } else if (s.shape_type === "text") {
      const wr = sd.wallRelative as Record<string, unknown> | undefined;
      if (
        sd.shapeViewMode === "elevation" &&
        wr &&
        typeof wr.wallId === "string" &&
        typeof sd.text === "string" &&
        sd.text &&
        wallRoom[wr.wallId as string]
      ) {
        wallNotes.push({
          id: s.id,
          wallId: wr.wallId as string,
          roomId: wallRoom[wr.wallId as string],
          text: sd.text as string,
          distanceFromWallStart: typeof wr.distanceFromWallStart === "number" ? wr.distanceFromWallStart : 0,
          elevationBottom: typeof wr.elevationBottom === "number" ? wr.elevationBottom : 0,
          width: typeof wr.width === "number" ? wr.width : 700,
          height: typeof wr.height === "number" ? wr.height : 250,
        });
      }
    }
  }
  return { wallSurfaces, wallNotes };
}

/**
 * One face of a wall as the worker reads it in the room's instructions (BACKLOG
 * surfaces-and-objects-in-all-three-views): "Vägg mot Kök: kakel till 2 050 mm,
 * ovanför målat NCS S 0502-Y". Structured, not text, so the worker's screen
 * words it in the worker's language.
 */
export type WallFinishLine = {
  wallId: string;
  /** The assigned room this face looks into. */
  roomId: string;
  /** The room on the wall's other side, by name; null for an outer wall or an unnamed room. */
  otherRoomName: string | null;
  lengthMM: number;
  band: { material: string; heightMM: number } | null;
  /** Code, make and product of the paint ("NCS S 0502-Y · Alcro Bestå"); null when only a colour swatch was picked. */
  paint: string | null;
};

const BAND_MATERIALS = ["tile", "mosaic", "stone", "panel", "concrete"];

function paintText(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const r = p as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const make = [s(r.brand), s(r.product)].filter(Boolean).join(" ");
  const parts = [s(r.code), make || null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function polyArea(pts: Point[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
}

/**
 * Each finished face of each wall (`shape_data.sides.front|back`: the lower band
 * and the paint) that looks into an assigned room. A face is matched to the
 * smallest room a point just off it falls in, as the planner's wall details do;
 * front is the side the wall's normal (-dy, dx) points to. A wall marked to be
 * torn out gets no finish.
 */
export function extractWallSideFinishes(
  wallShapes: ShapeRow[],
  roomPolys: (RoomPoly & { name?: string | null })[],
  assignedRoomIds: string[],
  mmPerWorld = 10
): WallFinishLine[] {
  const rooms = roomPolys
    .filter((r) => r.points.length >= 3)
    .map((r) => ({ ...r, area: polyArea(r.points) }));
  const out: WallFinishLine[] = [];
  for (const s of wallShapes) {
    if (s.shape_type !== "wall") continue;
    const sd = (s.shape_data || {}) as Record<string, unknown>;
    const sides = sd.sides as Record<string, Record<string, unknown> | undefined> | undefined;
    if (!sides) continue;
    if ((sd.metadata as Record<string, unknown> | undefined)?.phase === "demolish") continue;
    const c = (sd.coordinates || {}) as Record<string, number>;
    if (typeof c.x1 !== "number") continue;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (!L) continue;
    const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
    const thickness = typeof sd.thicknessMM === "number" ? sd.thicknessMM : 100;
    const offset = (thickness / 2 + 100) / mmPerWorld;
    const roomOn = (sign: number) => {
      const probes = [0.25, 0.5, 0.75].map((t) => ({
        x: c.x1 + ux * L * t - uy * offset * sign,
        y: c.y1 + uy * L * t + ux * offset * sign,
      }));
      let best: (typeof rooms)[number] | null = null;
      for (const r of rooms) {
        if (best && r.area >= best.area) continue;
        if (probes.some((p) => pointInPoly(p, r.points))) best = r;
      }
      return best;
    };
    const front = roomOn(1), back = roomOn(-1);
    /** Each room along a face, read every tenth of it: a face two rooms share has both. */
    const roomsAlong = (sign: number) => {
      const found = new Map<string, (typeof rooms)[number]>();
      for (let i = 1; i < 10; i++) {
        const p = { x: c.x1 + ux * L * (i / 10) - uy * offset * sign, y: c.y1 + uy * L * (i / 10) + ux * offset * sign };
        let best: (typeof rooms)[number] | null = null;
        for (const r of rooms) if ((!best || r.area < best.area) && pointInPoly(p, r.points)) best = r;
        if (best) found.set(best.id, best);
      }
      return [...found.values()];
    };
    const faces = [["front", front, back], ["back", back, front]] as const;
    const lineOf = (finish: Record<string, unknown>, room: (typeof rooms)[number], other: (typeof rooms)[number] | null) => {
      const lower = finish.lower as Record<string, unknown> | null | undefined;
      const band =
        lower && typeof lower.material === "string" && BAND_MATERIALS.includes(lower.material) && typeof lower.heightMM === "number"
          ? { material: lower.material, heightMM: Math.round(lower.heightMM) }
          : null;
      const paint = paintText(finish.paint);
      if (!band && !paint) return;
      out.push({
        wallId: s.id,
        roomId: room.roomId!,
        otherRoomName: other && other.roomId !== room.roomId && other.name ? String(other.name) : null,
        lengthMM: Math.round(L * mmPerWorld),
        band,
        paint,
      });
    };
    for (const [key, room, other] of faces) {
      const face = sides[key];
      if (!face) continue;
      // A face two rooms share (the bar of a T): a room with its own finish there has it, by its shape id.
      const byRoom = (face.byRoom ?? {}) as Record<string, Record<string, unknown>>;
      for (const [shapeId, finish] of Object.entries(byRoom)) {
        const own = rooms.find((r) => r.id === shapeId);
        if (own?.roomId && assignedRoomIds.includes(own.roomId)) lineOf(finish, own, other);
      }
      // The face's own finish goes to every room along it without one of its own.
      const along = Object.keys(byRoom).length ? roomsAlong(key === "front" ? 1 : -1) : room ? [room] : [];
      for (const r of along) if (r.roomId && assignedRoomIds.includes(r.roomId) && !byRoom[r.id]) lineOf(face, r, other);
    }
  }
  return out;
}
