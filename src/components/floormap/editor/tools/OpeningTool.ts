/**
 * OpeningTool — place doors/windows/sliding doors/passages on walls.
 *
 * The cursor projects onto the nearest wall (ghost preview shows the exact
 * cut); a click places the opening there. One tool class per opening kind,
 * mapped from the legacy toolbar's door_line/window_line/... tool ids so the
 * existing toolbar drives it unchanged.
 */

import { FloorMapShape } from '../../types';
import { viewShapes } from '../roomFocus';
import { useFloorMapStore } from '../../store';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import {
  findNearestWall,
  openingPlacement,
  OPENING_DEFAULT_WIDTH_MM,
  wallFrame,
} from '../geometry/openingGeometry';
import { openingFaceGuides, planFaceOf } from '../geometry/openingResize';
import { useEditorUiStore } from '../state/uiStore';
import { takesNoOpenings } from '../../utils/wallKind';

const SNAP_DISTANCE_PX = 30;

export class OpeningTool extends BaseTool {
  constructor(
    readonly id: string,
    private kind: NonNullable<FloorMapShape['openingKind']>
  ) {
    super();
  }

  private hover: { wallId: string; t: number } | null = null;

  deactivate(): void {
    this.hover = null;
    useEditorUiStore.getState().setOpeningGhost(null);
    useEditorUiStore.getState().setSnapFeedback([], []);
  }

  onPointerMove(e: ToolPointerEvent): void {
    const store = useFloorMapStore.getState();
    const maxDistance = SNAP_DISTANCE_PX / store.viewState.zoom;
    // A railing or a room boundary takes no door or window.
    const hit = findNearestWall(e.world, viewShapes(store.shapes).filter((s) => !takesNoOpenings(s)), store.currentPlanId, maxDistance);
    if (!hit) {
      this.hover = null;
      useEditorUiStore.getState().setOpeningGhost(null);
      useEditorUiStore.getState().setSnapFeedback([], []);
      return;
    }
    this.hover = { wallId: hit.wall.id, t: hit.t };
    const widthMM = OPENING_DEFAULT_WIDTH_MM[this.kind];
    const ghost = { positionOnWall: hit.t, metadata: { widthMM } };
    const placement = openingPlacement(ghost, hit.wall);
    useEditorUiStore
      .getState()
      .setOpeningGhost(placement ? { rect: placement.rect, valid: true } : null);
    // Live corner distances while aiming, same readout as when sliding
    useEditorUiStore.getState().setSnapFeedback([], openingFaceGuides(ghost, hit.wall, planFaceOf(hit.wall, store.shapes, store.currentPlanId, e.world)));
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0 || !this.hover) return;
    const placed = execute('opening.add', {
      wallId: this.hover.wallId,
      t: this.hover.t,
      kind: this.kind,
      ...(this.kind === 'niche' ? { nicheSide: this.sideOf(e.world, this.hover.wallId) } : {}),
    });
    if (!placed) return;
    // One click, one door: placed, selected, and the tool lets go — the next
    // click must not drop another one unasked (Cowork CW-F21). Shift keeps it.
    if (e.shiftKey) return;
    this.deactivate();
    const store = useFloorMapStore.getState();
    store.setSelectedShapeIds([placed.id]);
    store.setActiveTool('select');
  }

  /** The face of the wall the pointer is on: a niche opens toward where you clicked. */
  private sideOf(world: { x: number; y: number }, wallId: string): 'front' | 'back' {
    const wall = useFloorMapStore.getState().shapes.find((s) => s.id === wallId);
    const frame = wall ? wallFrame(wall) : null;
    if (!frame) return 'front';
    return (world.x - frame.a.x) * frame.n.x + (world.y - frame.a.y) * frame.n.y >= 0 ? 'front' : 'back';
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.deactivate();
      return false; // let the controller switch back to select
    }
    return false;
  }
}
