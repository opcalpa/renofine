/**
 * RoomObjectViews — the worker's per-room visual instruction surface (W4).
 * Shows the floor mini-map and/or the wall elevation, with a toggle to flip
 * between them when both layers carry objects. Used by both worker surfaces
 * (work cards + room cards) so they behave identically.
 */
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Map as MapIcon } from "lucide-react";
import { useWorkerPlan, usePlanHasRoom, usePlanExists } from "./workerPlanStore";
import { RoomMiniMap } from "./RoomMiniMap";
import { WallElevationMiniView } from "./WallElevationMiniView";
import { numberedInstructions, type PlanNote } from "./instructionNumbers";
import { instructionLaps, LAP_ABOVE, type JobPhoto, type LapPicture } from "./lapEntries";
import { InstructionLap } from "./InstructionLap";
import { WallFace } from "./WallFace";
import { PinnedImage } from "@/components/shared/PinnedImage";
import { alongRoom } from "./wallAlongRoom";

const RoomSheetPicture = lazy(() => import("./RoomSheetPicture"));
import type { FloorPlanObject, WallFinish, WallNote, WallObject, WallSurface } from "./roomObjectShared";

interface FloorPlanShape {
  id: string;
  roomId: string | null;
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeColor: string;
  name: string | null;
}

interface RoomObjectViewsProps {
  shapes: FloorPlanShape[];
  highlightRoomId: string | null;
  backgroundImage?: { url: string; x: number; y: number } | null;
  floorObjects?: FloorPlanObject[];
  wallObjects?: WallObject[];
  wallSurfaces?: WallSurface[];
  wallNotes?: WallNote[];
  ceilingHeightMm?: number | null;
  /** The room's and its walls' instructions from the drawing, listed before the numbered ones. */
  planNotes?: PlanNote[];
  /** Worker token — enables "ask a question" on tapped objects (W3). */
  token?: string;
  className?: string;
  /** A job without a room: the whole plan, every room's instructions, nothing highlighted. */
  wholePlan?: boolean;
  /** The room's name, the first word of an instruction's way ("Kök › Diskmaskin"). */
  roomName?: string | null;
  /** The job a question asked from an instruction lands on. */
  askTaskId?: string | null;
  /** Each wall face's length, band and paint: the picture of a wall's instruction. */
  wallFinishes?: WallFinish[];
  /** Photos the firm sent with the job(s) on this card: laps of their own. */
  jobPhotos?: JobPhoto[];
}

export function RoomObjectViews({
  shapes,
  highlightRoomId,
  backgroundImage,
  floorObjects,
  wallObjects,
  wallSurfaces,
  wallNotes,
  ceilingHeightMm,
  planNotes,
  token,
  className,
  wholePlan = false,
  roomName = null,
  askTaskId = null,
  wallFinishes,
  jobPhotos,
}: RoomObjectViewsProps) {
  const { t } = useTranslation();
  const planHasRoom = usePlanHasRoom(highlightRoomId);
  const planExists = usePlanExists();
  const openPlan = useWorkerPlan((s) => s.open);
  const planRows = useWorkerPlan((s) => s.rows);
  const inScope = (roomId: string | null) => wholePlan || roomId === highlightRoomId;

  // The wall view is one room's walls; a whole-job sheet is the plan.
  const hasWall =
    !wholePlan &&
    ((wallObjects || []).some((o) => o.roomId === highlightRoomId) ||
      (wallNotes || []).some((n) => n.roomId === highlightRoomId) ||
      (wallSurfaces || []).some((s) => s.roomId === highlightRoomId));
  const hasFloor =
    (shapes && shapes.length > 0) ||
    (floorObjects || []).some((o) => inScope(o.roomId));

  const [view, setView] = useState<"floor" | "wall">("floor");
  // The instructions read in the worker's language; one tap shows them as they were written.
  const [original, setOriginal] = useState(false);
  // Written instructions as numbers on the drawing and a list under it, in the worker's language.
  const instructions = numberedInstructions(wholePlan ? null : highlightRoomId, floorObjects, wallObjects);
  const translated = instructions.some((i) => i.original) || (planNotes ?? []).some((p) => p.translatedText);
  const numbers = new Map(instructions.map((i) => [i.id, i.n]));
  // Many instructions read one at a time; a few stay a list (kort instruktioner-en-lista-tva-linser).
  const laps = instructionLaps(
    planNotes,
    instructions,
    floorObjects,
    wallObjects,
    (shapes || []).filter((sh) => sh.roomId).map((sh) => ({ id: sh.roomId as string, name: sh.name })),
    jobPhotos,
    wholePlan ? null : highlightRoomId,
    wholePlan,
    wallNotes
  );
  const lapMode = laps.length > LAP_ABOVE;
  const [lapSort, setLapSort] = useState("all");
  const [lapIndex, setLapIndex] = useState(0);
  const lapShown = lapSort === "all" ? laps : laps.filter((l) => l.sort === lapSort);
  const lapNow = lapMode ? lapShown[Math.min(lapIndex, lapShown.length - 1)] : undefined;
  const focusId = lapNow?.objectId ?? null;
  // On the whole job the plan lights the room the open instruction is in, and its objects with it.
  const mapRoomId = wholePlan ? lapNow?.roomId ?? null : highlightRoomId;
  const pickLap = (objectId: string) => {
    const inShown = lapShown.findIndex((l) => l.objectId === objectId);
    if (inShown >= 0) return setLapIndex(inShown);
    setLapSort("all");
    setLapIndex(Math.max(0, laps.findIndex((l) => l.objectId === objectId)));
  };
  // Every instruction in the room as a number on its picture, in the order the laps run (Andrej-kortet punkt 2).
  const sheetMarks = (roomId: string) =>
    laps.flatMap((l, i) => {
      if (wholePlan && l.roomId !== roomId) return [];
      const on = l.objectId ? (floorObjects || []).find((o) => o.id === l.objectId) : undefined;
      if (on) return [{ key: l.key, n: i + 1, x: on.x, y: on.y }];
      const roomPts = (shapes || []).find((sh) => sh.roomId === roomId)?.points ?? [];
      const w = l.kind === "wall" && l.wallLine ? alongRoom(l.wallLine, roomPts) : undefined;
      return w ? [{ key: l.key, n: i + 1, x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 }] : [];
    });
  const pickLapKey = (key: string) => {
    const inShown = lapShown.findIndex((l) => l.key === key);
    if (inShown >= 0) return setLapIndex(inShown);
    setLapSort("all");
    setLapIndex(Math.max(0, laps.findIndex((l) => l.key === key)));
  };
  // An instruction's picture, drawn from what the worker already has: the plan, the wall's numbers, a photo.
  const renderPicture = (p: LapPicture, big: boolean) => {
    const h = big ? 520 : 200;
    if (p.kind === "photo") {
      return (
        <div className="flex h-full items-center justify-center overflow-hidden">
          <PinnedImage src={p.url} pins={p.pins} className="max-h-full object-contain" />
        </div>
      );
    }
    if (p.kind === "wall") {
      const finish =
        (wallFinishes || []).find((f) => f.wallId === p.wallId && (!p.roomId || f.roomId === p.roomId)) ??
        // A wall with only a written instruction: still its true length, bare (beslut 19 nov).
        (p.lengthMM && p.roomId
          ? { wallId: p.wallId, roomId: p.roomId, otherRoomName: null, lengthMM: p.lengthMM, band: null, paint: null }
          : null);
      return finish ? <WallFace finish={finish} heightMm={ceilingHeightMm ?? 2400} maxHeight={h} /> : null;
    }
    if (p.kind === "wallObject") {
      const onWall = (wallObjects || []).filter((o) => o.wallId === p.wallId);
      const notesOnWall = (wallNotes || []).filter((n) => n.wallId === p.wallId);
      if (onWall.length === 0 && notesOnWall.length === 0) return null;
      return (
        <WallElevationMiniView
          objects={onWall}
          roomId={onWall[0]?.roomId ?? notesOnWall[0].roomId}
          ceilingHeightMm={ceilingHeightMm}
          surfaces={(wallSurfaces || []).filter((x) => x.wallId === p.wallId)}
          notes={notesOnWall}
          numbers={numbers}
          token={token}
        />
      );
    }
    if (!shapes || shapes.length === 0) return null;
    const miniMap = (
      <RoomMiniMap
        shapes={shapes}
        highlightRoomId={p.roomId}
        backgroundImage={backgroundImage}
        objects={floorObjects}
        numbers={numbers}
        focusId={p.kind === "room" ? p.objectId : null}
        focusWall={p.kind === "room" ? p.wallLine : undefined}
        fitRoom={p.kind === "room"}
        showFilters={false}
        pickOnly
        onPick={pickLap}
        zoomControls={big}
        maxHeight={h}
        token={token}
      />
    );
    // The room as the sheet draws it (doors, windows, what stands there) when the plan came with the link.
    const roomInPlan = p.kind === "room" && planRows?.some((r) => r.shape_type === "room" && r.room_id === p.roomId);
    if (!roomInPlan || !planRows) return miniMap;
    return (
      <Suspense fallback={miniMap}>
        <RoomSheetPicture
          rows={planRows}
          roomId={p.roomId}
          marks={sheetMarks(p.roomId)}
          focusKey={lapNow?.key}
          focusWall={p.wallLine}
          onPick={pickLapKey}
          maxHeight={h}
          zoomControls={big}
        />
      </Suspense>
    );
  };

  if (lapMode) {
    return (
      <InstructionLap
        laps={laps}
        roomName={wholePlan ? null : roomName}
        sort={lapSort}
        index={lapIndex}
        onSort={(next) => {
          setLapSort(next);
          setLapIndex(0);
        }}
        onIndex={setLapIndex}
        original={original}
        onToggleOriginal={translated || laps.some((l) => l.original) ? () => setOriginal((o) => !o) : null}
        askTaskId={askTaskId}
        renderPicture={renderPicture}
        onWholePlan={planExists ? (roomId) => openPlan(roomId) : undefined}
      />
    );
  }

  // Force the only available view when one layer is empty.
  const active = !hasFloor && hasWall ? "wall" : !hasWall && hasFloor ? "floor" : view;

  if (!hasFloor && !hasWall) return null;

  return (
    <div className="space-y-2">
      {hasFloor && hasWall && (
        <div className="inline-flex rounded-lg border bg-background p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setView("floor")}
            className={`rounded-md px-2.5 py-1 transition ${
              active === "floor" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            {t("roomItems.floorView", "Floor plan")}
          </button>
          <button
            type="button"
            onClick={() => setView("wall")}
            className={`rounded-md px-2.5 py-1 transition ${
              active === "wall" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            {t("roomItems.wallView", "Wall view")}
          </button>
        </div>
      )}

      {/* One drawing, not two: the full-screen button sits on the plan it opens (beslut 18 nov § 5). */}
      <div className="relative">
      {((planHasRoom && highlightRoomId) || (wholePlan && planExists)) && (
        <button
          type="button"
          onClick={() =>
            openPlan(
              wholePlan ? null : highlightRoomId,
              instructions.map((i) => {
                const onWall = (wallObjects || []).find((o) => o.id === i.id);
                if (onWall) return { id: i.id, n: i.n, wallId: onWall.wallId, along: onWall.distanceFromWallStart + onWall.width / 2 };
                const onFloor = (floorObjects || []).find((o) => o.id === i.id);
                return onFloor ? { id: i.id, n: i.n, x: onFloor.x, y: onFloor.y } : { id: i.id, n: i.n };
              })
            )
          }
          className="absolute left-2 top-2 z-10 flex h-10 items-center gap-1.5 rounded-lg border bg-background/95 px-3 text-sm font-medium"
          data-testid="worker-open-plan"
        >
          <MapIcon className="h-4 w-4" />
          {t("worker.plan.open", "Öppna ritningen")}
        </button>
      )}

      {active === "floor" ? (
        <RoomMiniMap
          shapes={shapes}
          highlightRoomId={mapRoomId}
          backgroundImage={backgroundImage}
          objects={floorObjects}
          numbers={numbers}
          focusId={focusId}
          onPick={lapMode ? pickLap : undefined}
          zoomControls={!((planHasRoom && highlightRoomId) || (wholePlan && planExists))}
          token={token}
          className={className}
        />
      ) : (
        <WallElevationMiniView
          objects={wallObjects || []}
          roomId={highlightRoomId}
          ceilingHeightMm={ceilingHeightMm}
          surfaces={wallSurfaces}
          notes={wallNotes}
          numbers={numbers}
          token={token}
          className={className}
        />
      )}
      </div>


      {(instructions.length > 0 || (planNotes?.length ?? 0) > 0) && (
        <ol className="space-y-1 rounded-lg border px-3 py-2 text-sm" data-testid="worker-instructions">
          <li className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-medium uppercase">{t("worker.instructionsTitle", "Instruktioner")}</span>
            {translated && (
              <button type="button" className="underline-offset-2 hover:underline" onClick={() => setOriginal((o) => !o)} data-testid="worker-instructions-original">
                {original ? t("worker.showTranslated", "Visa översatt") : t("worker.showOriginal", "Visa original")}
              </button>
            )}
          </li>
          {(planNotes ?? []).map((p, i) => (
            <li key={`plan-${i}`} className="flex gap-2">
              <span className="w-4 shrink-0" />
              <span>
                <span className="text-muted-foreground">
                  {p.place
                    ? p.kind === "room"
                      ? p.place
                      : t("worker.planNoteWallIn", "Vägg i {{room}}", { room: p.place })
                    : p.kind === "room"
                      ? t("worker.planNoteRoom", "Rummet")
                      : t("worker.planNoteWall", "Vägg")}
                  :{" "}
                </span>
                <span className="whitespace-pre-wrap">{(!original && p.translatedText) || p.text}</span>
              </span>
            </li>
          ))}
          {instructions.map((i) => (
            <li key={i.id} className="flex gap-2">
              <span className="w-4 shrink-0 text-right tabular-nums text-muted-foreground">{i.n}</span>
              <span>
                <span className="text-muted-foreground">{i.title}: </span>
                <span className="whitespace-pre-wrap">{(original && i.original) || i.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
