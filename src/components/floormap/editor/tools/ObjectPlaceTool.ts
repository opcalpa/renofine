/**
 * ObjectPlaceTool — place library objects with a live true-footprint ghost.
 *
 * Industry-consensus behavior (Floorplanner/RoomSketcher/SmartDraw/IKEA):
 * the object being placed is live under the cursor at real scale; wall-aligned
 * objects magnetically snap flush to the nearest wall AND auto-rotate their
 * back against it; hold Cmd/Ctrl to suppress snapping. Click places the
 * object and selects it. Escape (or placing) returns to the select tool.
 *
 * The "Rita eget objekt" entry arms the same tool in draw mode: events go to
 * CustomObjectDrawTool (drag a rectangle / click a polygon) instead.
 */

import { useFloorMapStore } from '../../store';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { mmToWorld } from '../core/units';
import { computeObjectPlacement, placeObjectWithLinkage, placingAs, settledPlacement } from '../objects/placeObject';
import { useEditorUiStore } from '../state/uiStore';
import { CUSTOM_DRAW_ID } from '../../objectLibrary/definitions/custom';
import { CustomObjectDrawTool } from './CustomObjectDrawTool';

/** Drawing finished — back to select, like after a placement. */
const leaveObjectTool = () => {
  useFloorMapStore.getState().setPendingObjectId(null);
  useEditorUiStore.getState().setObjectGhost(null);
};

const isDrawMode = () => useFloorMapStore.getState().pendingObjectId === CUSTOM_DRAW_ID;

export class ObjectPlaceTool extends BaseTool {
  readonly id = 'object';

  private last: {
    center: { x: number; y: number };
    rotation: number;
    wallRelative: import('../../types').FloorMapShape['wallRelative'] | null;
  } | null = null;

  private readonly draw = new CustomObjectDrawTool(leaveObjectTool);

  deactivate(): void {
    this.draw.deactivate();
    this.last = null;
    useEditorUiStore.getState().setObjectGhost(null);
    useEditorUiStore.getState().setSnapFeedback([], []);
  }

  onPointerMove(e: ToolPointerEvent): void {
    if (isDrawMode()) {
      this.draw.onPointerMove(e);
      return;
    }
    const store = useFloorMapStore.getState();
    const defId = store.pendingObjectId;
    if (!defId) return;
    // As it will be put out: a searched form ("halvpelare") with its own wall rule and size.
    const { def, size } = placingAs(defId);
    if (!def) return;

    // The same placement as a drop from the panel (computeObjectPlacement): the wall, the neighbour along it, the
    // housing and the worktop, turned square to the room. The ghost shows where the click will put it.
    const snapped = computeObjectPlacement(defId, e.world, e.metaOrCtrl);
    if (!snapped) return;
    // Where the click will set it down, so the ghost never lies about the spot.
    const placed = e.metaOrCtrl ? snapped : settledPlacement(defId, snapped);
    const { center, rotation } = placed;
    const wallRelative = placed.wallRelative;

    this.last = { center, rotation, wallRelative };
    useEditorUiStore.getState().setObjectGhost({
      definitionId: def.id,
      center,
      rotation,
      widthWorld: mmToWorld(size?.width ?? def.dimensions.width),
      depthWorld: mmToWorld(size?.depth ?? def.dimensions.depth),
      snapped: !!wallRelative,
    });
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (isDrawMode()) {
      this.draw.onPointerDown(e);
      return;
    }
    if (e.button !== 0) return;
    const store = useFloorMapStore.getState();
    const defId = store.pendingObjectId;
    if (!defId) return;
    const placement = this.last ?? computeObjectPlacement(defId, e.world, e.metaOrCtrl) ?? { center: e.world, rotation: 0, wallRelative: null };
    placeObjectWithLinkage(defId, placement, e.metaOrCtrl);

    // Placed + selected (drop semantics) — return to the select tool.
    store.setPendingObjectId(null);
    useEditorUiStore.getState().setObjectGhost(null);
  }

  onPointerUp(e: ToolPointerEvent): void {
    if (isDrawMode()) this.draw.onPointerUp(e);
  }

  onDoubleClick(): void {
    if (isDrawMode()) this.draw.onDoubleClick();
  }

  onKeyDown(e: KeyboardEvent): boolean {
    // Escape drops an outline in progress and leaves in one go.
    if (isDrawMode() && this.draw.onKeyDown(e)) return true;
    if (e.key === 'Escape') {
      useFloorMapStore.getState().setPendingObjectId(null);
      this.deactivate();
      return false; // let the controller switch back to select
    }
    return false;
  }
}
