import type { ReactNode } from "react";

/**
 * The overview's module registry — see "Modulregler" in CLAUDE.md.
 *
 * Every module answers three questions, decided by three different things:
 *   1. Does it exist?        → `absentReason` (role + phase). Declared here.
 *   2. Is it shown?          → the module's own state. A "waiting" module
 *                              renders nothing when empty; "input" and
 *                              "status" shrink to one row instead.
 *   3. Where does it sit?    → `kind` picks the column, `rank` the order.
 *                              Fixed per role, never recomputed per load.
 *
 * `absentReason` returns WHY a module is not there, so the answer to
 * "varför ser jag inte Från fältet?" is read from here, not reconstructed.
 */

/** waiting = output that needs the user · input = they tell us · status = orientation */
export type OverviewModuleKind = "waiting" | "input" | "status";

export type OverviewRole = "firmaagare" | "hemagare" | "kund" | "medarbetare";

/**
 * lead: full width above the columns · tiles: the grid of equal tiles under
 * the lead (decided 2026-10-07, canvas "Översikt som brickor") ·
 * default: column by kind · trail: bottom of the main column — after the side
 * column on mobile, under the main modules on desktop.
 */
export type OverviewPlacement = "lead" | "tiles" | "column" | "trail";

export interface OverviewModuleDef {
  id: string;
  kind: OverviewModuleKind;
  placement?: OverviewPlacement;
  /** Lower sits higher. `default` covers every role not named. */
  rank: Partial<Record<OverviewRole, number>> & { default: number };
  /** null when the module exists for this viewer; otherwise the reason it does not. */
  absentReason: string | null;
  /** For `tiles`: returns grid children — one tile, or several (läget). */
  render: () => ReactNode;
  /** For `tiles`: what the tile opens, shown full width under the grid. */
  renderPanel?: () => ReactNode;
}

export interface OverviewLayout {
  lead: OverviewModuleDef[];
  tiles: OverviewModuleDef[];
  main: OverviewModuleDef[];
  side: OverviewModuleDef[];
  trail: OverviewModuleDef[];
  absent: { id: string; reason: string }[];
}

export function overviewRole(opts: {
  isHomeowner: boolean;
  isProjectOwner: boolean;
  canEdit: boolean;
}): OverviewRole {
  if (opts.isHomeowner) return opts.isProjectOwner ? "hemagare" : "kund";
  return opts.isProjectOwner || opts.canEdit ? "firmaagare" : "medarbetare";
}

const KIND_ORDER: Record<OverviewModuleKind, number> = { waiting: 0, input: 1, status: 2 };

function rankFor(def: OverviewModuleDef, role: OverviewRole): number {
  return def.rank[role] ?? def.rank.default;
}

/**
 * Kind sorts before rank, which is what makes "input never pushes waiting
 * down" a property of the layout rather than of each rank table.
 */
export function layoutOverviewModules(
  defs: OverviewModuleDef[],
  role: OverviewRole
): OverviewLayout {
  const layout: OverviewLayout = { lead: [], tiles: [], main: [], side: [], trail: [], absent: [] };

  const present = defs.filter((def) => {
    if (def.absentReason === null) return true;
    layout.absent.push({ id: def.id, reason: def.absentReason });
    return false;
  });

  const sorted = [...present].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || rankFor(a, role) - rankFor(b, role)
  );

  for (const def of sorted) {
    const placement = def.placement ?? "column";
    if (placement === "lead") layout.lead.push(def);
    else if (placement === "tiles") layout.tiles.push(def);
    else if (placement === "trail") layout.trail.push(def);
    else if (def.kind === "status") layout.side.push(def);
    else layout.main.push(def);
  }
  return layout;
}
