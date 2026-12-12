/**
 * What the 3D scene draws, worked out from the plan once per change: openings on their walls, fasning, the worktops
 * over each run, rounded corners and each wall's render data, the scene's bounds. Every layer of the scene reads it
 * from here (dom 9 dec, en sanning per sak: planens fakta), none works it out again.
 */
import { useMemo } from 'react';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { getWallGraph } from '../../editor/geometry/wallGraph';
import { faceRooms } from '../../editor/geometry/wallSides';
import { hostWallId, shownPhase, type Phase } from '../../editor/phase';
import { usePlanPhasing } from '../../editor/phaseState';
import { bendCornersInMm, wallBends, type WallBend } from '../utils/wallBends';
import { buildWallRenderData, fireplaceNiches, getSceneBounds, resolveOpenings } from '../utils/sceneModel';
import type { SceneObject } from '../utils/sceneObjects';
import { sceneWorktops } from '../utils/sceneWorktops';

export function useSceneModel(planId: string | null, walls: FloorMapShape[], rooms: FloorMapShape[], openings: FloorMapShape[], objects: SceneObject[], shapes: FloorMapShape[]) {
  const resolvedOpenings = useMemo(() => resolveOpenings(openings, walls, shapes), [openings, walls, shapes]);
  // Fasning, as the plan draws it: what stays grey, what is torn out a ghost (a door or a cabinet goes with its wall).
  const phasing = usePlanPhasing();
  const phases = useMemo(() => {
    const byId = new Map(shapes.map((s) => [s.id, s]));
    const out = new Map<string, Phase>();
    if (!phasing) return out;
    for (const s of shapes) out.set(s.id, shownPhase(s, true, byId.get(hostWallId(s) ?? '')));
    return out;
  }, [shapes, phasing]);
  const phaseOf = (id: string): Phase => phases.get(id) ?? 'existing';
  // A torn-out run gets its own worktop, torn out with it; the run that stays keeps its own.
  const worktops = useMemo(() => {
    if (!phasing) return sceneWorktops(objects);
    const torn = (o: (typeof objects)[number]) => phases.get(o.id) === 'demolish';
    return [...sceneWorktops(objects.filter((o) => !torn(o))), ...sceneWorktops(objects.filter(torn))];
  }, [objects, phasing, phases]);
  // A sink or a hob set into a worktop: the top it sits in, so it is drawn sunk in it, not as a box on it (D4).
  const fixtureTops = useMemo(() => {
    const tops = new Map<string, number>();
    for (const w of worktops) for (const c of w.cutouts) tops.set(c.id, w.bottom + w.thickness);
    return tops;
  }, [worktops]);
  // Rounded corners come from the plan's wall graph (the same bend the plan draws), in mm.
  const pixelsPerMm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm);
  // Keyed by value: dragging an object hands a new shapes array, but leaves the bends (and the walls) alone.
  const cornersKey = useMemo(
    () => JSON.stringify(bendCornersInMm(getWallGraph(shapes, planId), pixelsPerMm || 0.1)),
    [shapes, planId, pixelsPerMm]
  );
  const corners = useMemo(() => JSON.parse(cornersKey) as ReturnType<typeof bendCornersInMm>, [cornersKey]);
  const bends = useMemo(() => {
    if (!corners.length) return new Map<string, WallBend[]>();
    const lines = walls.flatMap((w) => {
      const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
      return typeof c?.x1 === 'number' ? [{ id: w.id, x1: c.x1, y1: c.y1!, x2: c.x2!, y2: c.y2!, thickness: w.thicknessMM || 150 }] : [];
    });
    return wallBends(lines, corners);
  }, [corners, walls]);
  // The holes fireplaces make in the walls behind them; keyed by value, so dragging a chair reads no face again.
  const nichesKey = JSON.stringify(fireplaceNiches(objects, walls));
  const cutOpenings = useMemo(() => {
    const niches = JSON.parse(nichesKey) as ReturnType<typeof fireplaceNiches>;
    return niches.length ? [...resolvedOpenings, ...niches] : resolvedOpenings;
  }, [resolvedOpenings, nichesKey]);
  const wallRenderData = useMemo(
    () => {
      // Which room each face looks into: the plan's own reading (faceRooms), on the stored walls and rooms. Read from
      // the store, keyed on the scene's walls and rooms: dragging an object must not read every face again.
      const stored = useFloorMapStore.getState().shapes;
      const byId = new Map(stored.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
      const facesOf = (id: string, side: 'front' | 'back') => {
        const w = byId.get(id);
        return w ? faceRooms(w, side, stored, planId) : null;
      };
      return buildWallRenderData(walls, rooms, cutOpenings, bends, facesOf);
    },
    [walls, rooms, cutOpenings, bends, planId]
  );

  const bounds = useMemo(
    () => getSceneBounds(walls, rooms, objects.map((o) => ({ x: o.centerX, y: o.centerY }))),
    [walls, rooms, objects]
  );
  return { resolvedOpenings, phasing, phases, phaseOf, worktops, fixtureTops, corners, bends, wallRenderData, bounds };
}

export type SceneModel = ReturnType<typeof useSceneModel>;
