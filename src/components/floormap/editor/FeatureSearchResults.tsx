/**
 * Functions in the palette's search (pass 7): rows above the objects, each
 * saying where the thing lives; a click takes the person there and closes the
 * palette. See featureSearch.ts for the index.
 */

import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import type { FloorMapShape, LineCoordinates, Tool } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { findFeatures, type FeatureId } from './featureSearch';
import { mmToWorld } from './core/units';
import { resolveSceneObject } from '../3d/utils/sceneObjects';
import { sceneWorktops } from '../3d/utils/sceneWorktops';
import { findRoomForWall } from './FloatingSelectionToolbar';
import { useViewJump } from './viewJump';

const TOOLS: Partial<Record<FeatureId, Tool>> = {
  measure: 'measure', door: 'door_line', window: 'window_line', sliding: 'sliding_door_line',
  passage: 'opening_line', niche: 'niche_line', wall: 'wall', room: 'room', text: 'text', calibrate: 'calibrate',
  line: 'line', rectangle: 'rectangle', circle: 'circle',
};

const onPlan = () => {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return shapes.filter((s) => !s.hidden && (!currentPlanId || !s.planId || s.planId === currentPlanId));
};

/** The base units under the plan's worktops, one group per worktop. */
function worktopGroups(): string[][] {
  const ppm = mmToWorld(1);
  const resolved = onPlan()
    .filter((s) => s.metadata?.isUnifiedObject)
    .map((o) => resolveSceneObject(o, ppm))
    .filter((o): o is NonNullable<typeof o> => !!o);
  return sceneWorktops(resolved).map((w) => w.groupIds);
}

const selectedOne = (type: FloorMapShape['type']): FloorMapShape | null => {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  const sel = shapes.filter((s) => selectedShapeIds.includes(s.id));
  return sel.length === 1 && sel[0].type === type ? sel[0] : null;
};

const wallLength = (w: FloorMapShape) => {
  const c = w.coordinates as LineCoordinates;
  return typeof c?.x1 === 'number' ? Math.hypot(c.x2 - c.x1, c.y2 - c.y1) : 0;
};

/** What a click on the row does. */
function runFeature(id: FeatureId): void {
  const store = useFloorMapStore.getState();
  const ui = useEditorUiStore.getState();
  const t = i18n.t.bind(i18n);
  const tool = TOOLS[id];
  if (tool) {
    store.setActiveTool(tool);
    return;
  }
  switch (id) {
    case 'worktop':
    case 'plinth': {
      const groups = worktopGroups();
      if (!groups.length) {
        toast(t('featureSearch.noBaseUnits', 'Lägg ut underskåp först: bänkskivan och sockeln kommer av sig själva över raden.'));
        store.setPendingObjectId('base_cabinet');
        return;
      }
      const ids = groups.flat();
      store.setActiveTool('select');
      if (id === 'worktop') {
        store.setSelectedShapeIds(groups[0]);
        ui.setWorktopDetailsIds(groups[0]);
      } else {
        store.setSelectedShapeIds(ids);
        if (ids.length > 1) ui.setMultiDetailsOpen(true);
        else ui.setObjectDetailsId(ids[0]);
      }
      return;
    }
    case 'glassWall': {
      const wall = selectedOne('wall');
      if (wall) ui.setWallDetailsId(wall.id);
      else {
        store.setActiveTool('wall');
        toast(t('featureSearch.glassWallHow', 'Rita väggen, markera den och välj Väggdetaljer → Sort: Glasvägg.'));
      }
      return;
    }
    case 'dimensionChain': {
      const longest = onPlan().filter((s) => s.type === 'wall').sort((a, b) => wallLength(b) - wallLength(a))[0];
      store.setActiveTool('select');
      if (longest) store.setSelectedShapeIds([longest.id]);
      toast(t('featureSearch.dimensionChainHow', 'Måttkedjan visas för den vägg som är markerad.'));
      return;
    }
    case 'cabinetChain': {
      // The wall with the most units (in the selected room when one is), opened in the wall view where the chain is.
      const room = selectedOne('room');
      const shapes = onPlan();
      const counts = new Map<string, number>();
      for (const s of shapes) {
        const rel = s.wallRelative;
        if (!s.metadata?.isUnifiedObject || !rel?.wallId || rel.width < 150) continue;
        if (room && s.roomId && room.roomId && s.roomId !== room.roomId) continue;
        counts.set(rel.wallId, (counts.get(rel.wallId) ?? 0) + 1);
      }
      const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      const wall = best ? shapes.find((s) => s.id === best[0]) : undefined;
      const host = room ?? (wall ? findRoomForWall(wall, store.shapes, store.currentPlanId) : null);
      if (wall && host) {
        ui.setElevationRequest({ roomShapeId: host.id, wallId: wall.id });
        return;
      }
      toast(t('featureSearch.cabinetChainHow', 'Lägg ut skåp mot en vägg först: väggvyn visar då måttkedjan över dem.'));
      store.setPendingObjectId('base_cabinet');
      return;
    }
    case 'wallView': {
      const wall = selectedOne('wall');
      const room = selectedOne('room') ?? (wall ? findRoomForWall(wall, store.shapes, store.currentPlanId) : null);
      if (room) ui.setElevationRequest({ roomShapeId: room.id, ...(wall ? { wallId: wall.id } : {}) });
      else toast(t('featureSearch.wallViewHow', 'Markera en vägg eller ett rum först, så öppnas väggvyn därifrån.'));
      return;
    }
    case 'view3d':
      store.setViewMode('3d');
      return;
    case 'shortcuts':
      ui.setShortcutsOpen(true);
      return;
    case 'takeoff':
      ui.setPlanTakeoffOpen(true);
      return;
    case 'import':
      // The plan's rail opens Lägg in on the next request (EditorToolbar).
      useViewJump.setState((s) => ({ importRequest: s.importRequest + 1 }));
      return;
    case 'floor': {
      const room = selectedOne('room');
      if (room) ui.setRoomPanelId(room.id);
      else toast(t('featureSearch.floorHow', 'Markera ett rum, så öppnas dess Golvdetaljer med golv och golvlist.'));
      return;
    }
  }
}

/** `first`: the rows stand above the objects (Sök), so no rule above them. */
export function FeatureSearchResults({ query, onDone, first, limit }: { query: string; onDone?: () => void; first?: boolean; limit?: number }) {
  const { t } = useTranslation();
  const hits = findFeatures(query, limit);
  if (!hits.length) return null;
  return (
    <div className={first ? 'mb-2 border-b pb-2' : 'mt-2 border-t pt-2'} data-testid="feature-search-results">
      <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {t('featureSearch.title', 'Funktioner')}
      </p>
      {hits.map((f) => (
        <button
          key={f.id}
          data-testid={`feature-${f.id}`}
          className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/50"
          onClick={() => {
            onDone?.();
            runFeature(f.id);
          }}
        >
          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-col whitespace-normal">
            <span className="text-sm">{t(f.labelKey, f.label)}</span>
            <span className="text-xs text-muted-foreground">{t(f.hintKey, f.hint)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
