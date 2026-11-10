/**
 * The finish text under a row of objects ("NCS S 0502-Y · Alcro"): one text per row that shares
 * the colour, not one per cabinet. Four units side by side each wrote their own label, wider than
 * the unit, and the four ran together into one unreadable line (blind review 5 nov, panelfynd 3).
 */

export interface FinishLabelInput {
  id: string;
  label: string;
  /** Centre in world units. */
  cx: number;
  cy: number;
  /** Degrees, as the object is drawn. */
  rotation: number;
  /** Footprint along the object's own x (width) and y (depth), world units. */
  w: number;
  d: number;
}

/** Where the one label of a row sits, in the owner's own frame: shifted `offset` along x, `width` wide. */
export interface FinishLabelSpan {
  offset: number;
  width: number;
}

const sameAngle = (a: number, b: number) => {
  const diff = (((a - b) % 360) + 360) % 360;
  return diff < 1 || diff > 359;
};

/**
 * For every object with a finish label: the span it draws the row's label over, or null when a
 * neighbour in the same row draws it. A row = same label, same rotation, on one line along the
 * object's width, with gaps of at most `gap` world units between neighbours.
 */
export function finishLabelSpans(items: FinishLabelInput[], gap: number): Map<string, FinishLabelSpan | null> {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const along = (it: FinishLabelInput) => {
    const r = (it.rotation * Math.PI) / 180;
    return { ux: Math.cos(r), uy: Math.sin(r) };
  };

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.label !== b.label || !sameAngle(a.rotation, b.rotation)) continue;
      const { ux, uy } = along(a);
      const dx = b.cx - a.cx;
      const dy = b.cy - a.cy;
      const t = dx * ux + dy * uy;
      const n = -dx * uy + dy * ux;
      if (Math.abs(n) > Math.max(a.d, b.d) / 2) continue;
      if (Math.abs(t) - (a.w + b.w) / 2 > gap) continue;
      parent[find(j)] = find(i);
    }
  }

  const rows = new Map<number, number[]>();
  items.forEach((_, i) => {
    const root = find(i);
    rows.set(root, [...(rows.get(root) ?? []), i]);
  });

  const out = new Map<string, FinishLabelSpan | null>();
  for (const members of rows.values()) {
    const first = items[members[0]];
    const { ux, uy } = along(first);
    const proj = (it: FinishLabelInput) => (it.cx - first.cx) * ux + (it.cy - first.cy) * uy;
    const lo = Math.min(...members.map((m) => proj(items[m]) - items[m].w / 2));
    const hi = Math.max(...members.map((m) => proj(items[m]) + items[m].w / 2));
    const mid = (lo + hi) / 2;
    // The unit nearest the middle carries the text, so it sits under the row's centre.
    const owner = members.reduce((best, m) =>
      Math.abs(proj(items[m]) - mid) < Math.abs(proj(items[best]) - mid) ? m : best,
    );
    for (const m of members) {
      out.set(items[m].id, m === owner ? { offset: mid - proj(items[m]), width: hi - lo } : null);
    }
  }
  return out;
}
