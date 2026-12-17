/**
 * SelectTool v1 — click select, shift-click add/remove, marquee on empty
 * space, drag to move selection (junction-aware for walls), Delete to remove.
 */

import { flipSofaUpdates } from '../objects/sofaEnds';
import { LineCoordinates } from '../../types';
import { useFloorMapStore } from '../../store';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { deleteWithUndo } from '../core/deleteWithUndo';
import { beginGesture, endGesture } from '../core/executor';
import { joinedWalls, wallsDragged } from '../geometry/wallStretch';
import { clearOfOtherRooms } from '../geometry/dropClear';
import { dragHearthFront } from '../objects/hearthGrip';
import { snap } from '../snapping/SnapEngine';
import { ObjectSize, gripLimits, isSizedObject, objectSize, objectSizeUpdates } from '../objects/objectSize';
import { boardFitUpdates } from '../objects/boardSnap';
import { hasTypedSize } from '../ObjectSizeFields';
import { onSizeLabel } from '../objects/sizeLabel';
import { settleMove, applySettled, settleTurn, moveRowLabel } from '../objects/settleMove';
import { roomOfThing } from '../objects/crossRoom';
import { applySettledUnit, inPlaceCopy, isStandingUnit, settleUnit } from '../objects/settleUnit';
import { isWallUnit } from '../objects/followLead';
import { turnedRotation } from '../../3d/utils/objectGrips';
import { faceRoomAt, wallFaceAtPoint } from '../../3d/wallFace';
import { editTogether, openDetailsFor } from '../../details/openDetails';
import { alongWallGuides, snapFreeEdge, snapWallEdge, wallGapAround } from '../objects/objectSnap';
import { mmToWorld, worldPerMm } from '../core/units';
import { viewShapes } from '../roomFocus';
import { WALL_WELD_MM } from '../geometry/wallGraph';
import { shapeBounds } from '../geometry/bounds';
import { wallSideOf } from '../geometry/wallSides';
import { openingFaceGuides, planFaceOf, resizeOpeningFromEnd } from '../geometry/openingResize';
import { OBJECT_CORNER_GAP_PX, dragObjectCorner } from '../objects/objectCornerGrip';
import { onWallWhereItStands, wallRoomAlong } from '../objects/gripWalls';
import { aroundCorner, aroundCornerLabel, applyAroundCorner, joinAroundCorner, leaveCorner, startCorner, type CornerDrag } from '../objects/builtinCorner';
import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { releaseRoomShape } from '../roomShapeRelease';
import {
  getObjectDef,
  isUnifiedObjectShape,
  objectPlacement,
  wallHalfThicknessMM,
} from '../objects/objectModel';
import { Point, useEditorUiStore } from '../state/uiStore';
import { fixRoomGap } from '../roomGapFix';
import { isLight, isSwitch, toggleControl } from '../objects/switchLinks';
import { assignToCircuit, isPowered } from '../objects/circuits';
import { mirrorCircuitsToList } from '../../utils/circuitList';
import { objectHostOf } from '../objects/objectHost';
import { planRooms, planZoneAt, polygonAreaM2, zoneAt } from '../../utils/floorZones';
import type { FloorMapShape } from '../../types';
import { snapToWallLine } from '../geometry/wallLineSnap';
import { snapToWallFace } from '../geometry/wallFaceSnap';
import { isWallFreeRoom } from '../geometry/roomGaps';
import { trackHoverShape } from './hoverTarget';
import { showWallDragHint, wallDragStart } from './wallDragHint';
import { dragCornerRadius } from './cornerRadiusDrag';

/** How close a hand-shaped room corner must come to a wall's inside to land on it. */
const FACE_SNAP_MM = 250;

type DragMode =
  | { kind: 'none' }
  /** `room`: pressed on a room's floor; a click without a drag selects it. */
  | { kind: 'maybe-marquee'; start: Point; room?: { id: string; shift: boolean } }
  | { kind: 'marquee'; start: Point }
  /** `copy`: Option/Alt was held at the press; the first move duplicates and drags the copies. */
  /** `wallFrom`: a joined wall moves only across itself; where its middle stood, for the hint (F209). */
  | {
      kind: 'move'; start: Point; last: Point; ids: string[]; copy?: true; wallFrom?: Point; unit?: { lead: string; grab: Point; from?: FloorMapShape[] };
      /** Walls outside the selection joined to it when the drag began: only these stretch along. */
      joined: string[];
      /** A drawing dragged whole (a copy, or rooms joined to nothing): it lands clear of other rooms. */
      whole?: true;
    }
  | { kind: 'junction'; at: Point; wallIds: string[]; grab?: Point }
  /** One wall's end on its own, out of its corner (wall-end-grips-detach-to-t). */
  | { kind: 'wall-end'; wallId: string; end: 'start' | 'end' }
  /** The grip inside a corner: into the bend rounds it; a click opens the radius in Väggdetaljer. */
  | { kind: 'corner-radius'; wallId: string; end: 'start' | 'end'; moved: boolean }
  | { kind: 'object-corner'; id: string; index: number; moved: boolean }
  /** One end of a door or window: its width, the other end (Shift: the middle) still. */
  | { kind: 'opening-end'; id: string; end: 'start' | 'end' }
  /** A corner of a room drawn without walls (room-boundaries-and-free-rooms step 4). */
  /** `release`: the room still follows its walls; the first move gives it a shape of its own. */
  | { kind: 'room-vertex'; roomId: string; index: number; release?: true }
  | { kind: 'object-move'; id: string; grabOffset: Point; attached: boolean; backToWall: boolean; copy?: true }
  | { kind: 'object-rotate'; id: string; center: Point; startPointerAngle: number; startRotation: number; startShape: FloorMapShape }
  /** The golvskydd's front edge on a fireplace: how far out it goes. */
  | { kind: 'hearth-front'; id: string }
  | {
      kind: 'object-resize';
      id: string;
      edge: ResizeEdge;
      start: ObjectSize;
      center: Point;
      rotation: number;
      /** Wall-hosted width handle: which end of the object (along its wall) moves. */
      wallEnd: 'start' | 'end' | null;
      /** A built-in bookcase pulled round the corner: the piece on the next wall (null while only in the corner). */
      corner?: CornerDrag;
    };

export type ResizeEdge = 'left' | 'right' | 'front' | 'back' | 'front-right' | 'front-left' | 'back-right' | 'back-left';

/** A corner grip: which way it points in the object's own frame (x right, y front). */
const CORNER_SIGNS: Partial<Record<ResizeEdge, [number, number]>> = {
  'front-right': [1, 1],
  'front-left': [-1, 1],
  'back-right': [1, -1],
  'back-left': [-1, -1],
};

/** Snap distance for object edges, in screen px. */
const EDGE_SNAP_PX = 8;
/**
 * Along a wall a unit always takes the corner or the next unit when it lands this close, however far
 * out the view is zoomed: 8 px was 4 mm at 195 % on a plan drawn in mm, and a cabinet dropped 5 mm
 * from the corner stayed there (Cowork varv 5, F504). A gap this small is never meant.
 */
const ALONG_WALL_SNAP_MIN_MM = 30;

type WallLine = { x1: number; y1: number; x2: number; y2: number };

/** Where a world point falls on a wall: mm along it from its start, and mm out along its left normal. */
function onWallMm(wall: { coordinates: unknown }, p: Point): { along: number; perp: number } | null {
  const c = wall.coordinates as WallLine;
  if (typeof c?.x1 !== 'number') return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return null;
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const ppm = worldPerMm();
  return {
    along: ((p.x - c.x1) * ux + (p.y - c.y1) * uy) / ppm,
    perp: ((p.x - c.x1) * -uy + (p.y - c.y1) * ux) / ppm,
  };
}

export class SelectTool extends BaseTool {
  readonly id = 'select';

  private drag: DragMode = { kind: 'none' };
  /** The room the moved thing stood in when the drag began: the row says "Flyttas till …" while it is in another. */
  private startRoom: string | null | undefined;
  /** Where the last press started, and whether it turned into a drag before release. */
  private pressAt: Point | null = null;
  private lastPressDragged = false;

  deactivate(): void {
    this.drag = { kind: 'none' };
    useEditorUiStore.getState().setMarquee(null);
    useEditorUiStore.getState().setHoverWallId(null);
    useEditorUiStore.getState().setHoverShapeId(null);
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    const store = useFloorMapStore.getState();
    this.pressAt = e.world;
    this.startRoom = undefined;
    useEditorUiStore.getState().setHoverShapeId(null);

    // "Koppla lampor": a click on a light links it to the switch (again unlinks);
    // a click on empty floor ends it. Nothing is selected or moved meanwhile.
    // "Välj brytare", the same from the light's side: a click on a switch links it to the light.
    const linkingLight = useEditorUiStore.getState().linkingLightId;
    if (linkingLight) {
      if (e.hitShape && isSwitch(e.hitShape)) {
        execute('shape.update', { id: e.hitShape.id, updates: { metadata: toggleControl(e.hitShape, linkingLight) } });
      } else if (!e.hitShape) {
        useEditorUiStore.getState().setLinkingLightId(null);
      }
      this.pressAt = null;
      return;
    }
    // "Koppla saker" on a group of the elcentral: a click on a socket, light or appliance puts it on the group
    // (again takes it off); a click on empty floor ends it.
    const linkingCircuit = useEditorUiStore.getState().linkingCircuit;
    if (linkingCircuit) {
      if (e.hitShape && isPowered(e.hitShape)) {
        const changes = assignToCircuit(store.shapes, e.hitShape.id, linkingCircuit).map((c) => ({ id: c.id, updates: { metadata: c.metadata } }));
        if (changes.length) {
          const before = store.shapes;
          execute('shapes.update', { label: i18n.t('circuits.undo', 'Grupp i elcentralen'), changes });
          mirrorCircuitsToList(before);
        }
      } else if (!e.hitShape) {
        useEditorUiStore.getState().setLinkingCircuit(null);
      }
      this.pressAt = null;
      return;
    }
    const linking = useEditorUiStore.getState().linkingSwitchId;
    if (linking) {
      const sw = store.shapes.find((s) => s.id === linking);
      if (sw && e.hitShape && isLight(e.hitShape)) {
        execute('shape.update', { id: sw.id, updates: { metadata: toggleControl(sw, e.hitShape.id) } });
      } else if (!e.hitShape) {
        useEditorUiStore.getState().setLinkingSwitchId(null);
      }
      this.pressAt = null;
      return;
    }

    // Dimension label: open the inline length editor instead of selecting.
    if (e.hitName?.startsWith('dim:')) {
      const [id, face] = e.hitName.slice(4).split(':');
      useEditorUiStore.getState().setWallLengthEditId(id, face === 'front' || face === 'back' ? face : null);
      return;
    }

    // Rotation grip on a selected library object.
    if (e.hitName?.startsWith('objrotate:')) {
      const id = e.hitName.slice(10);
      const shape = store.shapes.find((s) => s.id === id);
      if (shape && isUnifiedObjectShape(shape)) {
        const { center, rotation } = objectPlacement(shape);
        this.drag = {
          kind: 'object-rotate',
          id,
          center,
          startPointerAngle: (Math.atan2(e.world.y - center.y, e.world.x - center.x) * 180) / Math.PI,
          startRotation: rotation,
          startShape: shape,
        };
        beginGesture('Rotera objekt');
        return;
      }
    }

    if (e.hitName?.startsWith('hearthgrip:')) {
      this.drag = { kind: 'hearth-front', id: e.hitName.split(':')[1] };
      beginGesture('Golvskydd');
      return;
    }

    // Resize handle on a selected library object.
    if (e.hitName?.startsWith('objresize:')) {
      const [, id, edge] = e.hitName.split(':');
      const found = store.shapes.find((s) => s.id === id);
      const size = found ? objectSize(found) : null;
      if (found && size && isUnifiedObjectShape(found)) {
        beginGesture('Ändra storlek');
        // Standing with its back against a wall, it is on that wall: the wall's stops and corner apply.
        const shape = edge === 'left' || edge === 'right' ? onWallWhereItStands(found, store.shapes, store.currentPlanId) : found;
        const { center, rotation } = objectPlacement(shape);
        let wallEnd: 'start' | 'end' | null = null;
        const wall = shape.wallRelative && store.shapes.find((s) => s.id === shape.wallRelative!.wallId);
        if (wall && (edge === 'left' || edge === 'right')) {
          // The handle's side of the object, read along the wall's direction.
          const rad = (rotation * Math.PI) / 180;
          const sign = edge === 'right' ? 1 : -1;
          const c = wall.coordinates as WallLine;
          const dot = sign * (Math.cos(rad) * (c.x2 - c.x1) + Math.sin(rad) * (c.y2 - c.y1));
          wallEnd = dot >= 0 ? 'end' : 'start';
        }
        this.drag = { kind: 'object-resize', id, edge: edge as ResizeEdge, start: size, center, rotation, wallEnd };
        return;
      }
    }

    // Corner grip of a room with no walls: its corner is its shape.
    if (e.hitName?.startsWith('roomvertex:')) {
      const [, roomId, index] = e.hitName.split(':');
      const room = store.shapes.find((s) => s.id === roomId);
      const bound = !!room && !isWallFreeRoom(room, store.shapes, store.currentPlanId);
      this.drag = { kind: 'room-vertex', roomId, index: Number(index), ...(bound ? { release: true as const } : {}) };
      beginGesture('Flytta rummets hörn');
      return;
    }

    // The dashed gap line of a selected room: a click does what the bar's gap button does.
    if (e.hitName?.startsWith('roomgap:')) {
      fixRoomGap(e.hitName.slice('roomgap:'.length));
      return;
    }

    // Plus beyond a free wall end: draw on from there (a click; dragging it does nothing).
    if (e.hitName?.startsWith('wallplus:')) {
      const [, wallId, end] = e.hitName.split(':');
      const wall = store.shapes.find((s) => s.id === wallId);
      const c = wall?.coordinates as LineCoordinates | undefined;
      if (!wall || !c) return;
      const at = end === 'start' ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 };
      const kind = wall.metadata?.wallKind === 'boundary' ? ('boundary' as const) : undefined;
      useEditorUiStore.getState().setWallStartAt({ ...at, thicknessMM: wall.thicknessMM, wallKind: kind });
      store.setActiveTool('wall');
      return;
    }

        // End grip: only this wall's end moves; the other walls at the corner stay.
    if (e.hitName?.startsWith('wallend:')) {
      const [, wallId, end] = e.hitName.split(':');
      this.drag = { kind: 'wall-end', wallId, end: end === 'start' ? 'start' : 'end' };
      beginGesture('Flytta väggände');
      return;
    }

    // Hörnets grepp on a board (dom 8 dec § 5): drag rounds the corner, a click opens the radius to type.
    if (e.hitName?.startsWith('objcorner:')) {
      const [, id, index] = e.hitName.split(':');
      this.drag = { kind: 'object-corner', id, index: Number(index), moved: false };
      beginGesture(i18n.t('objectCorner.undo', 'Runda hörn'));
      return;
    }

    if (e.hitName?.startsWith('cornerradius:')) {
      const [, wallId, end] = e.hitName.split(':');
      this.drag = { kind: 'corner-radius', wallId, end: end === 'start' ? 'start' : 'end', moved: false };
      beginGesture(i18n.t('wallCorner.undo', 'Runda hörn'));
      return;
    }

    if (e.hitName?.startsWith('openingend:')) {
      const [, id, end] = e.hitName.split(':');
      this.drag = { kind: 'opening-end', id, end: end === 'start' ? 'start' : 'end' };
      beginGesture('Ändra bredd');
      return;
    }

    // Junction handle: drag moves every wall endpoint meeting at that point.
    if (e.hitName?.startsWith('junction:')) {
      const [, xs, ys, bend] = e.hitName.split(':');
      const at = { x: parseFloat(xs), y: parseFloat(ys) };
      const wallIds = store.shapes
        .filter((s) => s.type === 'wall' && s.coordinates && 'x1' in (s.coordinates as object))
        .filter((s) => {
          const c = s.coordinates as LineCoordinates;
          const weld = mmToWorld(WALL_WELD_MM);
          return Math.hypot(c.x1 - at.x, c.y1 - at.y) < weld || Math.hypot(c.x2 - at.x, c.y2 - at.y) < weld;
        })
        .map((s) => s.id);
      // A rounded corner's handle sits on the bend, off the corner point: keep that offset while dragging.
      const grab = bend === 'bend' ? { x: at.x - e.world.x, y: at.y - e.world.y } : undefined;
      this.drag = { kind: 'junction', at, wallIds, grab };
      beginGesture('Flytta hörn');
      return;
    }

    // A room shaped by its corners keeps the click on its own edge, also where the edge lies on a wall's
    // face: the double-click that adds a corner there must not lose the room to the wall on its first click
    // (red e2e 22 okt, once the import's dock framed the room smaller).
    const edgeRoom = !e.shiftKey ? this.shapedRoomEdgeAt(e.world) : null;
    // A room's name is its grip: dragging it moves the room.
    const labelRoom = e.hitName?.startsWith('roomlabel:') ? store.shapes.find((s) => s.id === e.hitName!.slice(10)) : null;
    const hit = labelRoom ?? edgeRoom ?? e.hitShape;

    // A finished plan is almost all floor: a drag there draws a marquee, never
    // moves the room by accident (Carl 2026-10-12). A click still selects it.
    if (hit?.type === 'room' && !labelRoom) {
      this.drag = { kind: 'maybe-marquee', start: e.world, room: { id: hit.id, shift: e.shiftKey } };
      return;
    }

    if (hit && !hit.locked) {
      const id = hit.id;
      const selected = store.selectedShapeIds;
      // A grouped shape selects (and moves) as its whole "eget objekt" unit —
      // shift-click still breaks out to toggle the single member.
      const groupMembers =
        hit.groupId && !e.shiftKey
          ? store.shapes.filter((s) => s.groupId === hit!.groupId).map((s) => s.id)
          : null;
      if (e.shiftKey) {
        store.setSelectedShapeIds(
          selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
        );
      } else if (groupMembers) {
        const already =
          groupMembers.length === selected.length && groupMembers.every((m) => selected.includes(m));
        if (!already) store.setSelectedShapeIds(groupMembers);
      } else if (!selected.includes(id)) {
        store.setSelectedShapeIds([id]);
      }
      if (hit.type === 'wall' && !e.shiftKey) {
        const face = wallFaceAtPoint(hit, e.world, store.shapes, store.currentPlanId);
        useEditorUiStore.getState().setWallFace(face ? { wallId: hit.id, ...face } : null);
      }
      const ids = useFloorMapStore.getState().selectedShapeIds;
      // Option/Alt-drag copies, as in every drawing program (Carl 2026-10-15).
      const copy = e.altKey && !e.shiftKey ? ({ copy: true } as const) : {};
      // A single library object drags with wall-magnet semantics
      // (capture → slide along wall → release with hysteresis).
      if (ids.length === 1 && isUnifiedObjectShape(hit) && ids[0] === hit.id) {
        const { center } = objectPlacement(hit);
        this.drag = {
          kind: 'object-move',
          id: hit.id,
          grabOffset: { x: center.x - e.world.x, y: center.y - e.world.y },
          attached: !!hit.wallRelative?.wallId,
          backToWall: !!hit.wallRelative?.wallId,
          ...copy,
        };
        beginGesture('copy' in copy ? 'Kopiera' : 'Flytta objekt');
        return;
      }
      const wallFrom = 'copy' in copy ? null : wallDragStart(useFloorMapStore.getState().shapes, ids);
      // A furniture or a selection of standing objects moves by the placement rule as one (dom 8 dec), held by the hit.
      const picked = useFloorMapStore.getState().shapes.filter((s) => ids.includes(s.id));
      // Things on one wall are held by the one on the wall, whichever was grabbed: a press on the books on a shelf
      // moves the shelf and its books as one (Carl 17 dec).
      const wallLead = hit.wallRelative?.wallId ? hit : picked.find((s) => s.wallRelative?.wallId);
      const leadOf = !ids.includes(hit.id)
        ? undefined
        : isStandingUnit(picked)
          ? hit
          : wallLead && isWallUnit([wallLead, ...picked.filter((s) => s.id !== wallLead.id)])
            ? wallLead
            : undefined;
      const unit = leadOf
        ? { lead: leadOf.id, grab: { x: objectPlacement(leadOf).center.x - e.world.x, y: objectPlacement(leadOf).center.y - e.world.y } }
        : undefined;
      // A copy is a drawing of its own: it takes along no wall it lies on, and what it passes on the way is not its own.
      const now = useFloorMapStore.getState().shapes;
      const joined = 'copy' in copy ? [] : [...joinedWalls(now, wallsDragged(now, ids))];
      // A drawing is its rooms with their walls: a room dragged by its name alone is no drawing, its walls hold it.
      const whole = picked.some((s) => s.type === 'room') && picked.some((s) => s.type === 'wall') && joined.length === 0;
      this.drag = {
        kind: 'move', start: e.world, last: e.world, ids, joined, ...copy, ...(whole ? { whole: true as const } : {}),
        ...(wallFrom ? { wallFrom } : {}), ...(unit ? { unit } : {}),
      };
      beginGesture('copy' in copy ? 'Kopiera' : 'Flytta', { settleRooms: whole || ('copy' in copy ? 'all' : false) });
      return;
    }

    // Empty space: begin (potential) marquee; plain click clears selection.
    if (!e.shiftKey) store.clearSelection();
    this.drag = { kind: 'maybe-marquee', start: e.world };
  }

  onPointerMove(e: ToolPointerEvent): void {
    const ui = useEditorUiStore.getState();
    this.copyOnFirstMove();
    if (this.drag.kind === 'none') {
      this.trackHoverWall(e);
      trackHoverShape(e);
    }

    if (this.drag.kind === 'maybe-marquee') {
      if (Math.hypot(e.world.x - this.drag.start.x, e.world.y - this.drag.start.y) > 2) {
        this.drag = { kind: 'marquee', start: this.drag.start };
      if (!e.shiftKey) useFloorMapStore.getState().clearSelection();
      }
    }

    if (this.drag.kind === 'marquee') {
      ui.setMarquee({ start: this.drag.start, end: e.world });
      return;
    }

    if (this.drag.kind === 'wall-end') {
      this.dragWallEnd(this.drag.wallId, this.drag.end, e);
      return;
    }

    if (this.drag.kind === 'opening-end') {
      this.dragOpeningEnd(this.drag.id, this.drag.end, e);
      return;
    }

    if (this.drag.kind === 'object-corner') {
      const store = useFloorMapStore.getState();
      const zoom = store.viewState.zoom || 1;
      if (!this.drag.moved && (!this.pressAt || Math.hypot(e.world.x - this.pressAt.x, e.world.y - this.pressAt.y) * zoom < 3)) return;
      this.drag = { ...this.drag, moved: true };
      dragObjectCorner(this.drag.id, this.drag.index, e.world, OBJECT_CORNER_GAP_PX / zoom, store.shapes);
      return;
    }

    if (this.drag.kind === 'corner-radius') {
      const zoom = useFloorMapStore.getState().viewState.zoom || 1;
      if (!this.drag.moved && (!this.pressAt || Math.hypot(e.world.x - this.pressAt.x, e.world.y - this.pressAt.y) * zoom < 3)) return;
      this.drag = { ...this.drag, moved: true };
      dragCornerRadius(this.drag.wallId, this.drag.end, e.world, e.metaOrCtrl);
      return;
    }

    if (this.drag.kind === 'room-vertex') {
      const { roomId, index } = this.drag;
      if (this.drag.release) {
        // A click is no drag: a room that follows its walls lets go only when a corner really moves.
        const zoom = useFloorMapStore.getState().viewState.zoom || 1;
        if (!this.pressAt || Math.hypot(e.world.x - this.pressAt.x, e.world.y - this.pressAt.y) * zoom < 3) return;
        const bound = useFloorMapStore.getState().shapes.find((s) => s.id === roomId);
        if (bound) releaseRoomShape(bound, i18n.t('floormap.roomGap.release', 'Forma golvytan för hand'));
        toast(i18n.t('floormap.roomGap.releasedByCorner', 'Rummet följer inte väggarna längre. "Låt golvytan följa väggarna" i rummets rad tar tillbaka det.'));
        this.drag = { kind: 'room-vertex', roomId, index };
      }
      const room = useFloorMapStore.getState().shapes.find((s) => s.id === roomId);
      const points = (room?.coordinates as { points?: Point[] } | undefined)?.points;
      if (!room || !points?.[index]) return;
      const result = snap({ point: e.world, disabled: e.metaOrCtrl });
      ui.setSnapFeedback(result.glyphs, result.guides);
      // A floor shaped by hand ends at the walls' inside, and drops into a room corner where two meet.
      const face = e.metaOrCtrl ? null : snapToWallFace(e.world, useFloorMapStore.getState().shapes, useFloorMapStore.getState().currentPlanId, mmToWorld(FACE_SNAP_MM));
      const to = face?.point ?? result.point;
      const next = points.map((p, i) => (i === index ? to : p));
      execute('shape.update', {
        id: roomId,
        updates: { coordinates: { ...(room.coordinates as object), points: next } as FloorMapShape['coordinates'], area: parseFloat(polygonAreaM2(next).toFixed(2)) },
      });
      return;
    }

    if (this.drag.kind === 'junction') {
      const result = snap({
        point: this.drag.grab ? { x: e.world.x + this.drag.grab.x, y: e.world.y + this.drag.grab.y } : e.world,
        disabled: e.metaOrCtrl,
        forceOrtho: e.shiftKey,
        ignoreIds: this.drag.wallIds,
        anchors: this.farEnds(this.drag.at, this.drag.wallIds),
      });
      ui.setSnapFeedback(result.glyphs, result.guides);
      if (result.point.x === this.drag.at.x && result.point.y === this.drag.at.y) return;
      execute('junction.move', { at: this.drag.at, to: result.point });
      this.drag = { ...this.drag, at: result.point };
      return;
    }

    if (this.drag.kind === 'object-move') {
      this.dragObject(e);
      return;
    }

    if (this.drag.kind === 'object-rotate') {
      this.rotateObject(e);
      return;
    }

    if (this.drag.kind === 'object-resize') {
      this.resizeObject(e);
      return;
    }

    if (this.drag.kind === 'hearth-front') {
      dragHearthFront(this.drag.id, e.world, e.metaOrCtrl);
      return;
    }

    if (this.drag.kind === 'move' && this.drag.unit) {
      this.dragUnit(e, this.drag.ids, this.drag.unit);
      return;
    }

    if (this.drag.kind === 'move') {
      // Move incrementally with grid-snapped delta from the last position;
      // the whole gesture becomes ONE undo entry via the transaction in onPointerUp.
      const result = snap({ point: e.world, disabled: e.metaOrCtrl, ignoreIds: this.drag.ids });
      const dx = result.point.x - this.drag.last.x;
      const dy = result.point.y - this.drag.last.y;
      if (dx === 0 && dy === 0) return;
      this.moveSelection(this.drag.ids, dx, dy, this.drag.joined);
      this.drag = { ...this.drag, last: result.point };
      this.updateOpeningGuides(this.drag.ids);
      if (this.drag.wallFrom) showWallDragHint(useFloorMapStore.getState().shapes, this.drag.ids, this.drag.wallFrom, e.world);
    }
  }

  /**
   * An Option/Alt-drag leaves the originals where they were and drags copies
   * made in place. Made on the first move, not at the press, so an Alt-click
   * leaves no copy lying on top of the original. Same gesture, one Ångra.
   */
  private copyOnFirstMove(): void {
    const drag = this.drag;
    if ((drag.kind !== 'move' && drag.kind !== 'object-move') || !drag.copy) return;
    const ids = drag.kind === 'move' ? drag.ids : [drag.id];
    const copies = execute('selection.duplicate', { ids, offset: { x: 0, y: 0 } }) ?? [];
    if (drag.kind === 'move') {
      const now = useFloorMapStore.getState().shapes;
      const leadShape = drag.unit ? now.find((s) => s.id === drag.unit!.lead) : undefined;
      const lead = leadShape ? inPlaceCopy(leadShape, copies, now) : undefined;
      this.drag = {
        ...drag,
        ids: copies.length ? copies : ids,
        copy: undefined,
        unit: drag.unit && lead ? { ...drag.unit, lead } : undefined,
      };
      return;
    }
    // The object's own copy: the one not hosted inside another copy.
    const shapes = useFloorMapStore.getState().shapes;
    const own = copies.find((id) => {
      const shape = shapes.find((s) => s.id === id);
      return shape && !copies.includes(objectHostOf(shape)?.id ?? '');
    }) ?? copies[0];
    this.drag = { ...drag, id: own ?? drag.id, attached: false, copy: undefined };
    if (own) useFloorMapStore.getState().setSelectedShapeIds([own]);
  }

  /**
   * Wall-magnet drag for a single object: capture, slide, release
   * (hysteresis). On a wall its ends snap to the next unit and the corner
   * face; free, its edges snap to other objects and walls. Either way the
   * blue guides show the gaps. Cmd/Ctrl drags freely.
   */
  /** The wall under the pointer, kept while the pointer stays near it (the plus lies just past its end). */
  private trackHoverWall(e: ToolPointerEvent): void {
    const ui = useEditorUiStore.getState();
    if (e.hitShape?.type === 'wall') return ui.setHoverWallId(e.hitShape.id);
    if (e.hitName?.startsWith('wallplus:')) return;
    const id = ui.hoverWallId;
    const wall = id ? useFloorMapStore.getState().shapes.find((s) => s.id === id) : null;
    const c = wall?.coordinates as LineCoordinates | undefined;
    if (!c) return ui.setHoverWallId(null);
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((e.world.x - c.x1) * dx + (e.world.y - c.y1) * dy) / L2));
    const d = Math.hypot(e.world.x - (c.x1 + dx * t), e.world.y - (c.y1 + dy * t));
    if (d * useFloorMapStore.getState().viewState.zoom > 36) ui.setHoverWallId(null);
  }

  /** The row's room while moving: the room the thing is in now, when that is not where the drag began. */
  private roomNow(lead: FloorMapShape): string | null {
    const store = useFloorMapStore.getState();
    if (this.startRoom === undefined) this.startRoom = roomOfThing(lead, store.shapes, store.currentPlanId)?.id ?? null;
    const moved = store.shapes.find((s) => s.id === lead.id);
    const now = moved ? roomOfThing(moved, store.shapes, store.currentPlanId)?.id ?? null : null;
    return now !== this.startRoom ? now : null;
  }

  /** A furniture or several standing objects, by the placement rule as one box (dom 8 dec), held by the part hit. */
  private dragUnit(e: ToolPointerEvent, ids: string[], unit: { lead: string; grab: Point; from?: FloorMapShape[] }): void {
    const store = useFloorMapStore.getState();
    // Things on one wall (shelves and their books) are settled from where they hung when the drag began, as the turn
    // grip is: off the wall halfway across the room they are no wall unit any more, and would reach the next wall
    // unturned (Carl 17 dec). Read on the first step, after an Alt-drag has made its copies.
    let from = unit.from;
    if (!from) {
      const parts = store.shapes.filter((s) => ids.includes(s.id));
      const held = parts.find((s) => s.id === unit.lead);
      from = held && isWallUnit([held, ...parts.filter((s) => s.id !== held.id)]) ? parts : [];
      if (this.drag.kind === 'move' && this.drag.unit) this.drag = { ...this.drag, unit: { ...this.drag.unit, from } };
    }
    const onWall = from.length > 0;
    const lead = (onWall ? from : store.shapes).find((s) => s.id === unit.lead);
    if (!lead) return;
    const zoom = store.viewState.zoom || 1;
    const edge = EDGE_SNAP_PX / zoom;
    const free = e.metaOrCtrl || !store.projectSettings.objectSnapEnabled;
    this.roomNow(lead);
    const settled = settleUnit({
      lead,
      members: (onWall ? from : store.shapes).filter((s) => ids.includes(s.id) && s.id !== lead.id),
      target: { x: e.world.x + unit.grab.x, y: e.world.y + unit.grab.y },
      shapes: viewShapes(store.shapes),
      planId: store.currentPlanId,
      attached: false,
      backToWall: onWall,
      free,
      noWall: e.metaOrCtrl,
      into: e.world,
      reach: { capture: edge, release: edge, edge, alongMm: edge / worldPerMm() },
    });
    applySettledUnit(settled);
    const row = moveRowLabel(settled, store.shapes, this.roomNow(lead));
    useEditorUiStore.getState().setDraft([], row ? e.world : null, row);
  }

  private dragObject(e: ToolPointerEvent): void {
    if (this.drag.kind !== 'object-move') return;
    const store = useFloorMapStore.getState();
    const ui = useEditorUiStore.getState();
    const shape = store.shapes.find((s) => s.id === (this.drag as { id: string }).id);
    const def = shape ? getObjectDef(shape) : null;
    if (!shape || !def) return;

    const target = {
      x: e.world.x + this.drag.grabOffset.x,
      y: e.world.y + this.drag.grabOffset.y,
    };
    const zoom = store.viewState.zoom || 1;
    const edgeSnapWorld = EDGE_SNAP_PX / zoom;
    // Release threshold is larger than capture so the object doesn't flicker
    // on and off the wall right at the boundary.
    const captureMargin = Math.max(20 / zoom, mmToWorld(150));
    const releaseMargin = captureMargin + 15 / zoom;

    // The magnet's object switch (or Cmd) frees the edges; Cmd also lets go of the wall.
    const objFree = e.metaOrCtrl || !store.projectSettings.objectSnapEnabled;
    // One rule in every view (dom 7 dec): the wall, the neighbour, never into anything, rest on what is under it.
    this.roomNow(shape);
    const settled = settleMove({
      shape,
      target,
      shapes: viewShapes(store.shapes),
      planId: store.currentPlanId,
      attached: this.drag.attached,
      backToWall: this.drag.backToWall,
      free: objFree,
      noWall: e.metaOrCtrl,
      into: e.world,
      reach: {
        capture: captureMargin,
        release: releaseMargin,
        edge: edgeSnapWorld,
        alongMm: Math.max(edgeSnapWorld / worldPerMm(), ALONG_WALL_SNAP_MIN_MM),
      },
    });
    applySettled(shape.id, settled);
    const nowIn = this.roomNow(shape);
    const guides = settled.wallRelative && !objFree ? alongWallGuides(shape.id, settled.wallRelative, useFloorMapStore.getState().shapes) : settled.guides;
    ui.setSnapFeedback([], guides);
    const row = moveRowLabel(settled, store.shapes, nowIn);
    ui.setDraft([], row ? e.world : null, row);
    this.drag = { ...this.drag, attached: settled.attached };
  }

  /**
   * Resize-handle drag. The opposite edge stays put; a wall-hosted object
   * keeps its back on the wall and its moving end snaps to the next unit or
   * the corner face. Sizes step by 50 mm (Cmd/Ctrl: free), and the live size
   * reads at the cursor.
   */
  private resizeObject(e: ToolPointerEvent): void {
    if (this.drag.kind !== 'object-resize') return;
    const { id, edge, start, center, rotation, wallEnd } = this.drag;
    const store = useFloorMapStore.getState();
    const ui = useEditorUiStore.getState();
    const shape = store.shapes.find((s) => s.id === id);
    if (!shape) return;
    const ppm = worldPerMm();
    const zoom = store.viewState.zoom || 1;
    const thresholdMm = EDGE_SNAP_PX / zoom / ppm;
    const objFree = e.metaOrCtrl || !store.projectSettings.objectSnapEnabled;
    const lim = gripLimits(shape);
    const step = (mm: number) => Math.max(lim.min, objFree ? Math.round(mm) : Math.round(mm / lim.step) * lim.step);
    const rel = shape.wallRelative;
    const wall = rel ? store.shapes.find((s) => s.id === rel.wallId) : undefined;
    const at = wall ? onWallMm(wall, e.world) : null;

    let next: Partial<ObjectSize>;
    let updates: ReturnType<typeof objectSizeUpdates>;
    const corner = CORNER_SIGNS[edge];
    if (corner) {
      // A corner keeps the shape: both measures scale alike, the opposite corner (Shift: the centre) stays.
      const [sx, sy] = corner;
      const rad = (rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const vx = e.world.x - center.x;
      const vy = e.world.y - center.y;
      const lx = (vx * cos + vy * sin) / ppm;
      const ly = (-vx * sin + vy * cos) / ppm;
      const w0 = start.width;
      const d0 = start.depth ?? start.width;
      const rawW = e.shiftKey ? 2 * sx * lx : sx * lx + w0 / 2;
      const rawD = e.shiftKey ? 2 * sy * ly : sy * ly + d0 / 2;
      const k = Math.max(0, (rawW * w0 + rawD * d0) / (w0 * w0 + d0 * d0));
      const width = step(w0 * k);
      const depth = Math.max(lim.min, Math.round((width * d0) / w0));
      const cx = e.shiftKey ? 0 : (sx * (width - w0)) / 2;
      const cy = e.shiftKey ? 0 : (sy * (depth - d0)) / 2;
      const moved = { x: center.x + (cx * cos - cy * sin) * ppm, y: center.y + (cx * sin + cy * cos) * ppm };
      next = { width, depth };
      updates = objectSizeUpdates(shape, next, store.shapes, { center: moved });
      if (updates) execute('shape.update', { id, updates });
      ui.setDraft([], e.world, `${Math.round(width).toLocaleString('sv-SE')} × ${Math.round(depth).toLocaleString('sv-SE')} mm`);
      return;
    }
    if (rel && wall && at && wallEnd && e.shiftKey) {
      // Shift: the middle stays and both ends move alike, never past the corner or the next unit.
      const mid = rel.distanceFromWallStart + rel.width / 2;
      const range = wallGapAround(id, rel, store.shapes);
      const room = range ? 2 * Math.min(mid - range.lo, range.hi - mid) : Infinity;
      next = { width: Math.min(room, step(2 * Math.abs(at.along - mid))) };
      updates = objectSizeUpdates(shape, next, store.shapes, { along: 'middle' });
    } else if (rel && wall && at && wallEnd && this.roundCorner(e, shape, wallEnd, objFree)) {
      return;
    } else if (rel && wall && at && wallEnd) {
      // Width along the wall: the fixed end is where the gesture started.
      const fixed = wallEnd === 'end' ? rel.distanceFromWallStart : rel.distanceFromWallStart + rel.width;
      const edgeAt = objFree ? { edge: at.along, snapped: false } : snapWallEdge(id, rel, store.shapes, at.along, thresholdMm);
      const raw = wallEnd === 'end' ? edgeAt.edge - fixed : fixed - edgeAt.edge;
      // Never past the corner face or into the next unit: rounding up stops there.
      const range = wallGapAround(id, rel, store.shapes);
      const room = range ? (wallEnd === 'end' ? range.hi - fixed : fixed - range.lo) : Infinity;
      const width = Math.min(room, edgeAt.snapped ? Math.max(lim.min, Math.round(raw)) : step(raw));
      next = { width };
      updates = objectSizeUpdates(shape, next, store.shapes, { along: wallEnd === 'end' ? 'start' : 'end' });
    } else if (rel && wall && at) {
      // Depth from the wall face out to the pointer; the back stays on the wall.
      next = { depth: step(Math.abs(at.perp) - wallHalfThicknessMM(wall)) };
      updates = objectSizeUpdates(shape, next, store.shapes);
    } else if (rotation % 90 === 0) {
      // Free, axis-aligned object: the moving edge follows the pointer along
      // one world axis and snaps to other objects' edges and the wall face on
      // its side; the opposite edge stays.
      const local = { right: [1, 0], left: [-1, 0], front: [0, 1], back: [0, -1] }[edge];
      const turns = ((rotation / 90) % 4 + 4) % 4;
      let [dx, dy] = local;
      for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
      const axis: 'x' | 'y' = dx !== 0 ? 'x' : 'y';
      const sign = dx !== 0 ? dx : dy;
      const extent = edge === 'left' || edge === 'right' ? start.width : start.depth ?? start.width;
      const fixed = center[axis] - (sign * extent * ppm) / 2;
      const raw = e.world[axis];
      if (e.shiftKey) {
        // Shift: the centre stays, the opposite edge mirrors the one dragged.
        const size = step((2 * (raw - center[axis]) * sign) / ppm);
        next = edge === 'left' || edge === 'right' ? { width: size } : { depth: size };
        updates = objectSizeUpdates(shape, next, store.shapes, { center });
        if (updates) execute('shape.update', { id, updates });
        ui.setDraft([], e.world, `${Math.round(size).toLocaleString('sv-SE')} mm`);
        return;
      }
      const snappedEdge = objFree
        ? { edge: raw, snapped: false }
        : snapFreeEdge(shape, axis, fixed, raw, viewShapes(store.shapes), store.currentPlanId, EDGE_SNAP_PX / zoom);
      const mm = ((snappedEdge.edge - fixed) * sign) / ppm;
      // Never into a wall: the side stops at the wall face (Carl 17 dec).
      const other = axis === 'x' ? 'y' : 'x';
      const acrossHalf = ((edge === 'left' || edge === 'right' ? start.depth ?? start.width : start.width) * ppm) / 2;
      const wallRoom = objFree ? Infinity : wallRoomAlong(axis, fixed, sign, [center[other] - acrossHalf, center[other] + acrossHalf], start.bottom ?? 0, (start.bottom ?? 0) + (start.height ?? 1), viewShapes(store.shapes), store.currentPlanId);
      const size = Math.min(wallRoom, snappedEdge.snapped ? Math.max(lim.min, Math.round(mm)) : step(mm));
      const moved = { ...center, [axis]: fixed + (sign * size * ppm) / 2 };
      next = edge === 'left' || edge === 'right' ? { width: size } : { depth: size };
      updates = objectSizeUpdates(shape, next, store.shapes, { center: moved });
    } else {
      // Free object at an odd angle: work in its own frame, the opposite edge fixed.
      const rad = (rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const vx = e.world.x - center.x;
      const vy = e.world.y - center.y;
      const lx = (vx * cos + vy * sin) / ppm;
      const ly = (-vx * sin + vy * cos) / ppm;
      const w0 = start.width;
      const d0 = start.depth ?? start.width;
      let cx = 0;
      let cy = 0;
      if (e.shiftKey) {
        // Shift: the centre stays.
        next = edge === 'right' || edge === 'left' ? { width: step(2 * Math.abs(lx)) } : { depth: step(2 * Math.abs(ly)) };
      } else if (edge === 'right' || edge === 'left') {
        const width = step(edge === 'right' ? lx + w0 / 2 : w0 / 2 - lx);
        cx = edge === 'right' ? -w0 / 2 + width / 2 : w0 / 2 - width / 2;
        next = { width };
      } else {
        const depth = step(edge === 'front' ? ly + d0 / 2 : d0 / 2 - ly);
        cy = edge === 'front' ? -d0 / 2 + depth / 2 : d0 / 2 - depth / 2;
        next = { depth };
      }
      const moved = {
        x: center.x + (cx * cos - cy * sin) * ppm,
        y: center.y + (cx * sin + cy * cos) * ppm,
      };
      updates = objectSizeUpdates(shape, next, store.shapes, { center: moved });
    }
    if (updates) execute('shape.update', { id, updates });

    const label = next.width != null ? next.width : next.depth!;
    ui.setDraft([], e.world, `${Math.round(label).toLocaleString('sv-SE')} mm`);
    const after = useFloorMapStore.getState().shapes.find((s) => s.id === id);
    ui.setSnapFeedback([], after?.wallRelative ? alongWallGuides(id, after.wallRelative, useFloorMapStore.getState().shapes) : []);
  }

  /**
   * A built-in bookcase's, shelf's, bench's or sofa's end pulled into the corner and on along the next wall (Carl 17 dec): this one to the corner,
   * a second piece there. True when the corner took the step; false gives the grip its own rule back.
   */
  private roundCorner(e: ToolPointerEvent, shape: FloorMapShape, wallEnd: 'start' | 'end', free: boolean): boolean {
    if (this.drag.kind !== 'object-resize') return false;
    const ui = useEditorUiStore.getState();
    const held = this.drag.corner;
    const round = aroundCorner(held?.start ?? shape, wallEnd, e.world, useFloorMapStore.getState().shapes, { held: !!held, free });
    if (!round) {
      if (held) leaveCorner(shape.id, held);
      if (held) this.drag = { ...this.drag, corner: undefined };
      return false;
    }
    this.drag = { ...this.drag, corner: applyAroundCorner(shape.id, wallEnd, round, held ?? startCorner(shape)) };
    ui.setDraft([], e.world, aroundCornerLabel(round, (k, f, o) => i18n.t(k, f, o) as string));
    ui.setSnapFeedback([], []);
    return true;
  }

  /** Rotation-grip drag: 15° steps, Cmd free (Carl 8 dec); never into anything, as a move. */
  private rotateObject(e: ToolPointerEvent): void {
    if (this.drag.kind !== 'object-rotate') return;
    const { center, startPointerAngle, startRotation, startShape, id } = this.drag;
    const pointerAngle = (Math.atan2(e.world.y - center.y, e.world.x - center.x) * 180) / Math.PI;
    const rotation = turnedRotation(startRotation, startPointerAngle, pointerAngle, e.metaOrCtrl);
    // Settled from where the turn began, as 3D does: the shape as it stands now has already been pushed clear by the
    // last frame, so it would stand in the table and count the table as something it began in.
    const at = e.metaOrCtrl ? center : settleTurn(startShape, rotation, useFloorMapStore.getState().shapes);
    execute('object.moveTo', { id, center: at, rotation, wallRelative: null });
    // Live angle readout at the cursor
    useEditorUiStore.getState().setDraft([], e.world, `${Math.round(rotation)}°`);
  }

  /** Corner-distance readout while a single opening slides along its wall. */
  private updateOpeningGuides(ids: string[]): void {
    if (ids.length !== 1) return;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const opening = shapes.find((s) => s.id === ids[0]);
    if (opening?.type !== 'opening' || !opening.parentWallId) return;
    const wall = shapes.find((s) => s.id === opening.parentWallId);
    if (!wall) return;
    useEditorUiStore.getState().setSnapFeedback([], openingFaceGuides(opening, wall, planFaceOf(wall, shapes, currentPlanId)));
  }

  onPointerUp(e: ToolPointerEvent): void {
    const ui = useEditorUiStore.getState();
    const store = useFloorMapStore.getState();
    const zoom = store.viewState.zoom || 1;
    this.lastPressDragged = !!this.pressAt && Math.hypot(e.world.x - this.pressAt.x, e.world.y - this.pressAt.y) * zoom > 3;

    // A press on a room's floor that never became a marquee was a click on the room.
    if (this.drag.kind === 'maybe-marquee' && this.drag.room) {
      const { id, shift } = this.drag.room;
      const selected = store.selectedShapeIds;
      store.setSelectedShapeIds(shift ? (selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]) : [id]);
    }

    // A click on a locked drawing (where no room lies) picks the drawing itself, so its
    // opacity and "Rita av" are one click away; a drag over it still draws a marquee (Carl 16 okt).
    if (this.drag.kind === 'maybe-marquee' && !this.drag.room && !e.shiftKey) {
      const layer = store.shapes
        // A hidden underlay (Rätta: Dölj bilden) is out of sight and out of reach (blind review 31 okt).
        .filter((s) => s.type === 'image' && s.locked && !s.hidden && (s.planId === store.currentPlanId || !s.planId))
        .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0))
        .find((s) => {
          const c = s.coordinates as { x: number; y: number; width: number; height: number };
          return e.world.x >= c.x && e.world.x <= c.x + c.width && e.world.y >= c.y && e.world.y <= c.y + c.height;
        });
      if (layer) store.setSelectedShapeIds([layer.id]);
    }

    if (this.drag.kind === 'marquee') {
      const { start } = this.drag;
      const minX = Math.min(start.x, e.world.x);
      const maxX = Math.max(start.x, e.world.x);
      const minY = Math.min(start.y, e.world.y);
      const maxY = Math.max(start.y, e.world.y);
      // CAD convention: left → right takes what lies wholly inside, right →
      // left everything the box touches. A room only ever comes along whole.
      const crossing = e.world.x < start.x;
      const hitIds = store.shapes
        .filter((s) => s.planId === store.currentPlanId || !s.planId)
        .filter((s) => !s.locked && !s.hidden && s.type !== 'image')
        .filter((s) => {
          const b = shapeBounds(s);
          if (!b) return false;
          const inside = b.minX >= minX && b.maxX <= maxX && b.minY >= minY && b.maxY <= maxY;
          if (inside || !crossing || s.type === 'room') return inside;
          return b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY;
        })
        .map((s) => s.id);
      const merged = e.shiftKey
        ? Array.from(new Set([...store.selectedShapeIds, ...hitIds]))
        : hitIds;
      store.setSelectedShapeIds(merged);
      ui.setMarquee(null);
    }

    if (this.drag.kind === 'corner-radius' && !this.drag.moved) ui.openWallCorner(this.drag.wallId, this.drag.end);
    if (this.drag.kind === 'object-corner' && !this.drag.moved) ui.openObjectRow(this.drag.id, 'object-corners', this.drag.index);

    if (
      this.drag.kind === 'move' ||
      this.drag.kind === 'corner-radius' ||
      this.drag.kind === 'object-corner' ||
      this.drag.kind === 'junction' ||
      this.drag.kind === 'wall-end' ||
      this.drag.kind === 'opening-end' ||
      this.drag.kind === 'room-vertex' ||
      this.drag.kind === 'object-move' ||
      this.drag.kind === 'object-rotate' ||
      this.drag.kind === 'object-resize' ||
      this.drag.kind === 'hearth-front'
    ) {
      // A board let go between two boards fills the gap (a shelf between its gables).
      if (this.drag.kind === 'object-move' && !e.metaOrCtrl && store.projectSettings.objectSnapEnabled) {
        const now = useFloorMapStore.getState().shapes;
        const dropped = now.find((s) => s.id === (this.drag as { id: string }).id);
        const fit = dropped ? boardFitUpdates(dropped, now, EDGE_SNAP_PX / zoom) : null;
        if (fit && dropped) execute('shape.update', { id: dropped.id, updates: fit });
      }
      if (this.drag.kind === 'object-resize' && this.drag.corner) joinAroundCorner(this.drag.id, this.drag.corner);
      const moved = this.drag.kind === 'move' && (this.drag.last.x !== this.drag.start.x || this.drag.last.y !== this.drag.start.y);
      if (this.drag.kind === 'move' && this.drag.whole && moved) this.landClear(this.drag);
      endGesture();
      ui.setSnapFeedback([], []);
      ui.setDraft([], null, null);
    }
    this.drag = { kind: 'none' };
  }

  /**
   * Move one wall's end. Another wall's end within reach welds to it (an L);
   * another wall's centre line within reach takes it as a T; otherwise the
   * end goes where the pointer is (grid and guides as for any point).
   */
  private dragWallEnd(wallId: string, end: 'start' | 'end', e: ToolPointerEvent): void {
    const store = useFloorMapStore.getState();
    const ui = useEditorUiStore.getState();
    const wall = store.shapes.find((s) => s.id === wallId);
    if (!wall) return;
    const c = wall.coordinates as LineCoordinates;
    // The other end anchors the wall's angle: near square it snaps straight, Shift holds it straight.
    const anchor = end === 'start' ? { x: c.x2, y: c.y2 } : { x: c.x1, y: c.y1 };
    const result = snap({ point: e.world, anchor, forceOrtho: e.shiftKey, disabled: e.metaOrCtrl, ignoreIds: [wallId] });
    let point = result.point;
    const onEnd = result.glyphs.some((g) => g.kind === 'endpoint');
    if (!onEnd && !e.metaOrCtrl && !e.shiftKey) {
      const onLine = snapToWallLine(e.world, store.shapes, store.currentPlanId, EDGE_SNAP_PX / store.viewState.zoom, [wallId]);
      if (onLine) point = onLine.point;
    }
    ui.setSnapFeedback(result.glyphs, result.guides);
    const next = end === 'start' ? { ...c, x1: point.x, y1: point.y } : { ...c, x2: point.x, y2: point.y };
    if (next.x1 === c.x1 && next.y1 === c.y1 && next.x2 === c.x2 && next.y2 === c.y2) return;
    execute('shape.update', { id: wallId, updates: { coordinates: next } });
  }

  /** Width of a door or window from one end; the readout shows the width and the corners. */
  private dragOpeningEnd(id: string, end: 'start' | 'end', e: ToolPointerEvent): void {
    const shapes = useFloorMapStore.getState().shapes;
    const opening = shapes.find((s) => s.id === id);
    const wall = opening?.parentWallId ? shapes.find((s) => s.id === opening.parentWallId) : undefined;
    if (!opening || !wall) return;
    const next = resizeOpeningFromEnd(opening, wall, end, e.world, { centred: e.shiftKey, free: e.metaOrCtrl });
    if (!next) return;
    if (next.widthMM !== opening.metadata?.widthMM || Math.abs(next.positionOnWall - (opening.positionOnWall ?? 0.5)) > 1e-6) {
      execute('shape.update', { id, updates: { positionOnWall: next.positionOnWall, metadata: { ...opening.metadata, widthMM: next.widthMM } } });
    }
    this.updateOpeningGuides([id]);
    // Shift is found by nobody unless the readout says it (blind review 20 okt).
    const hint = e.shiftKey ? i18n.t('floormap.opening.centredHint', 'mitten står still') : i18n.t('floormap.opening.shiftHint', 'Shift: mitten står still');
    useEditorUiStore.getState().setDraft([], e.world, `${next.widthMM} mm · ${hint}`);
  }

  /** The other end of each wall meeting at a dragged corner. */
  private farEnds(at: Point, wallIds: string[]): Point[] {
    const weld = mmToWorld(WALL_WELD_MM);
    return useFloorMapStore
      .getState()
      .shapes.filter((s) => wallIds.includes(s.id))
      .map((s) => {
        const c = s.coordinates as LineCoordinates;
        return Math.hypot(c.x1 - at.x, c.y1 - at.y) < weld ? { x: c.x2, y: c.y2 } : { x: c.x1, y: c.y1 };
      });
  }

  // v1 moves the selection rigidly; walls connected to unselected walls keep
  // their own endpoints. Junction-aware topology editing arrives with the
  // room phase.
  private moveSelection(ids: string[], dx: number, dy: number, joined?: string[]): void {
    execute('shape.move', { ids, dx, dy, ...(joined ? { joined } : {}) });
  }

  /** A whole drawing let go over other rooms goes on until it lies clear of them, and the row says so. */
  private landClear(drag: { ids: string[]; start: Point; last: Point }): void {
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const shift = clearOfOtherRooms(shapes, drag.ids, currentPlanId, { x: drag.last.x - drag.start.x, y: drag.last.y - drag.start.y });
    if (!shift) return;
    execute('shape.move', { ids: drag.ids, dx: shift.x, dy: shift.y, joined: [] });
    toast(i18n.t('floormap.selection.landedClear', 'Lagd bredvid de andra rummen, så att inget rum hamnar ovanpå ett annat.'));
  }

  onDoubleClick(e: ToolPointerEvent): void {
    // A second press that became a drag (place an object, then grab it at
    // once) is a move, not a double-click: the panel must not open and take
    // the keyboard.
    if (this.lastPressDragged) return;
    // Linking lights: two quick clicks link and unlink, they open nothing.
    if (useEditorUiStore.getState().linkingSwitchId || useEditorUiStore.getState().linkingCircuit) return;
    // A double-click on one of several selected shapes edits them all.
    const selection = useFloorMapStore.getState().selectedShapeIds;
    // (When they can be edited together: the rule every way in shares, details/openDetails.ts.)
    const all = useFloorMapStore.getState().shapes.filter((s) => selection.includes(s.id));
    if (selection.length > 1 && e.hitShape && selection.includes(e.hitShape.id) && editTogether(all)) {
      openDetailsFor(e.hitShape.id);
      return;
    }
    if (this.editRoomCorners(e)) return;
    if (e.hitName?.startsWith('roomlabel:')) {
      const roomId = e.hitName.slice(10);
      const room = useFloorMapStore.getState().shapes.find((s) => s.id === roomId);
      if (room) useEditorUiStore.getState().setRoomPanelId(room.id, zoneAt(room, e.world)?.id ?? null);
      return;
    }
    if (e.hitShape?.type === 'text') {
      useEditorUiStore.getState().setTextEditId(e.hitShape.id);
      return;
    }
    // On the size written on your own board or box: type the measures right there (Carl 1 dec).
    if (e.hitShape && hasTypedSize(e.hitShape) && onSizeLabel(e.hitShape, e.world, useFloorMapStore.getState().viewState.zoom || 1)) {
      useEditorUiStore.getState().setObjectSizeEditId(e.hitShape.id);
      return;
    }
    if (e.hitShape && (isSizedObject(e.hitShape) || e.hitShape.type === 'opening')) {
      openDetailsFor(e.hitShape.id);
      return;
    }
    if (e.hitShape?.type === 'wall') {
      // The face clicked and the room it looks into come first, as from 3D and the wall view.
      const store = useFloorMapStore.getState();
      const face = wallFaceAtPoint(e.hitShape, e.world, store.shapes, store.currentPlanId);
      const side = face?.side ?? wallSideOf(e.hitShape, e.world);
      const at = face ? faceRoomAt(e.hitShape, face.side, face.t, store.shapes, store.currentPlanId) : null;
      openDetailsFor(e.hitShape.id, { side, roomId: at?.roomId ?? at?.room?.id ?? null });
      return;
    }
    // Rooms open Golvdetaljer beside the canvas, like walls and objects; the
    // full room dialog and the naming dialog are one click away in its footer.
    // A double-click on a floor zone opens that zone — also where it runs on
    // into the next room: the zone is opened in the room that holds it.
    if (e.hitShape?.type === 'room') {
      const store = useFloorMapStore.getState();
      const hit = planZoneAt(planRooms(store.shapes, store.currentPlanId), e.world);
      if (hit) {
        // The panel follows the selection: select the room that holds the zone.
        if (hit.room.id !== e.hitShape.id) store.setSelectedShapeIds([hit.room.id]);
        useEditorUiStore.getState().setRoomPanelId(hit.room.id, hit.zone.id);
      }
      else useEditorUiStore.getState().setRoomPanelId(e.hitShape.id, null);
    }
  }

  /** The selected corner-shaped room whose edge (not a corner) lies within reach of `at`, if any. */
  private shapedRoomEdgeAt(at: Point): FloorMapShape | null {
    const store = useFloorMapStore.getState();
    const reach = 8 / store.viewState.zoom;
    for (const room of store.shapes.filter((s) => s.type === 'room' && store.selectedShapeIds.includes(s.id))) {
      const points = (room.coordinates as { points?: Point[] }).points ?? [];
      if (points.length < 3 || !isWallFreeRoom(room, store.shapes, store.currentPlanId)) continue;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        if (!len2) continue;
        const t = Math.max(0, Math.min(1, ((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / len2));
        if (t <= 0.02 || t >= 0.98) continue;
        if (Math.hypot(a.x + t * (b.x - a.x) - at.x, a.y + t * (b.y - a.y) - at.y) <= reach) return room;
      }
    }
    return null;
  }

  /**
   * A room shaped by its corners (one with grips): a double-click on a corner
   * takes it away, a double-click on an edge between corners adds one there
   * (Carl 2026-10-19). Never fewer than three corners.
   */
  private editRoomCorners(e: ToolPointerEvent): boolean {
    const store = useFloorMapStore.getState();
    const area = (points: Point[]) => parseFloat(polygonAreaM2(points).toFixed(2));
    const save = (room: FloorMapShape, points: Point[]) =>
      execute('shape.update', { id: room.id, updates: { coordinates: { ...(room.coordinates as object), points } as FloorMapShape['coordinates'], area: area(points) } });
    if (e.hitName?.startsWith('roomvertex:')) {
      const [, roomId, index] = e.hitName.split(':');
      const room = store.shapes.find((s) => s.id === roomId);
      const points = (room?.coordinates as { points?: Point[] } | undefined)?.points;
      if (!room || !points || points.length <= 3) return true;
      save(room, points.filter((_, i) => i !== Number(index)));
      return true;
    }
    const reach = 8 / store.viewState.zoom;
    for (const room of store.shapes.filter((s) => s.type === 'room' && store.selectedShapeIds.includes(s.id))) {
      const points = (room.coordinates as { points?: Point[] }).points ?? [];
      if (points.length < 3 || !isWallFreeRoom(room, store.shapes, store.currentPlanId)) continue;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        if (!len2) continue;
        const t = Math.max(0, Math.min(1, ((e.world.x - a.x) * (b.x - a.x) + (e.world.y - a.y) * (b.y - a.y)) / len2));
        const at = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
        if (t <= 0.02 || t >= 0.98 || Math.hypot(at.x - e.world.x, at.y - e.world.y) > reach) continue;
        save(room, [...points.slice(0, i + 1), at, ...points.slice(i + 1)]);
        return true;
      }
    }
    return false;
  }

  onKeyDown(e: KeyboardEvent): boolean {
    const store = useFloorMapStore.getState();
    if ((e.key === 'Delete' || e.key === 'Backspace') && store.selectedShapeIds.length > 0) {
      deleteWithUndo(store.selectedShapeIds);
      return true;
    }
    if (e.key === 'Escape' && store.selectedShapeIds.length > 0) {
      store.clearSelection();
      return true;
    }
    // F flips the hinge/side of a selected opening
    if (e.key.toLowerCase() === 'f' && store.selectedShapeIds.length === 1) {
      const shape = store.shapes.find((s) => s.id === store.selectedShapeIds[0]);
      if (shape?.type === 'opening') {
        execute('opening.flip', { id: shape.id });
        return true;
      }
      // A sofa's ends change sides (sofa-ends-and-corner): the chaise to the other side.
      const sofaFlip = shape && !shape.locked ? flipSofaUpdates(shape, store.shapes) : null;
      if (sofaFlip && shape) {
        execute('shape.update', { id: shape.id, updates: sofaFlip });
        return true;
      }
    }
    // R rotates a selected library object 90° (RoomSketcher's Q convention)
    if (e.key.toLowerCase() === 'r' && store.selectedShapeIds.length === 1) {
      const shape = store.shapes.find((s) => s.id === store.selectedShapeIds[0]);
      if (shape && isUnifiedObjectShape(shape)) {
        execute('object.rotate', { id: shape.id, degrees: 90 });
        return true;
      }
    }
    // Arrow keys nudge the selection: 10 mm, Shift = 100 mm, Alt = 1 mm (as in 3D)
    if (e.key.startsWith('Arrow') && store.selectedShapeIds.length > 0) {
      const step = mmToWorld(e.altKey ? 1 : e.shiftKey ? 100 : 10);
      const delta: Record<string, { dx: number; dy: number }> = {
        ArrowLeft: { dx: -step, dy: 0 },
        ArrowRight: { dx: step, dy: 0 },
        ArrowUp: { dx: 0, dy: -step },
        ArrowDown: { dx: 0, dy: step },
      };
      const d = delta[e.key];
      if (d) {
        execute('shape.move', { ids: store.selectedShapeIds, ...d });
        return true;
      }
    }
    return false;
  }
}
