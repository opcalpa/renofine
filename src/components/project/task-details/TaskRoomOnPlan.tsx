/**
 * The work's room as the drawing has it, on the work's Översikt (F808): the
 * room lit on its plan, what goes on each wall ("Vägg mot Kök: kakel till
 * 2 050 mm") and a way into the drawing, centred on the room. Before this the
 * walls were only under Relaterat and nothing led back to the drawing.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { PenTool } from "lucide-react";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { shapeDataInWorld } from "@/lib/shapeUnits";
import { RoomMiniMap } from "@/components/worker/RoomMiniMap";
import { WallFinishList } from "@/components/worker/WallFinishList";
import { drawnWallFinishes } from "@/components/worker/drawnWallFinishes";
import { useFloorMapStore } from "@/components/floormap/store";

interface PlanRoom {
  id: string;
  roomId: string | null;
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeColor: string;
  name: string | null;
}

function roomPoints(data: Record<string, unknown>): Array<{ x: number; y: number }> {
  const raw = data.points ?? data.coordinates;
  const list = Array.isArray(raw) ? raw : (raw as { points?: unknown } | undefined)?.points;
  return Array.isArray(list)
    ? list.filter((p): p is { x: number; y: number } => typeof p?.x === "number" && typeof p?.y === "number")
    : [];
}

/** The room's plan: every room drawn on the same plan as the work's room. */
async function loadRoomPlan(roomId: string): Promise<{ rooms: PlanRoom[]; finishes: ReturnType<typeof drawnWallFinishes> }> {
  const [{ data: own }, { data: row }] = await Promise.all([
    supabase.from("floor_map_shapes").select("plan_id").eq("room_id", roomId).eq("shape_type", "room").not("plan_id", "is", null).limit(1).maybeSingle(),
    supabase.from("rooms").select("dimensions").eq("id", roomId).maybeSingle(),
  ]);
  const finishes = drawnWallFinishes(row?.dimensions, roomId);
  if (!own?.plan_id) return { rooms: [], finishes };
  const { data: shapes } = await supabase
    .from("floor_map_shapes")
    .select("id, room_id, shape_data, schema_version, rooms(name)")
    .eq("plan_id", own.plan_id)
    .eq("shape_type", "room");
  const rooms = (shapes ?? []).map((s) => ({
    id: s.id,
    roomId: s.room_id,
    points: roomPoints(shapeDataInWorld((s.shape_data ?? {}) as Record<string, unknown>, s.schema_version)),
    color: "transparent",
    strokeColor: "",
    name: (s.rooms as { name?: string } | null)?.name ?? null,
  }));
  return { rooms, finishes };
}

export function TaskRoomOnPlan({ roomId }: { roomId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ["task-room-plan", roomId],
    queryFn: () => loadRoomPlan(roomId),
    staleTime: 60_000,
  });

  const onPlan = !!data?.rooms.some((r) => r.roomId === roomId && r.points.length >= 3);
  if (!data || (!onPlan && data.finishes.length === 0)) return null;

  const showInDrawing = () => {
    useFloorMapStore.getState().setPendingFocusRoomId(roomId);
    navigate({ search: "?tab=spaceplanner&subtab=floorplan" });
  };

  return (
    <div className="space-y-1.5" data-testid="task-room-on-plan">
      <Label className="rf-section-label">{t("taskDetail.inDrawing", "I ritningen")}</Label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {onPlan && (
          <RoomMiniMap
            shapes={data.rooms}
            highlightRoomId={roomId}
            className="w-full shrink-0 rounded-lg border sm:w-48"
          />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <WallFinishList finishes={data.finishes} roomId={roomId} />
          {onPlan && (
            <button
              type="button"
              onClick={showInDrawing}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              data-testid="task-show-in-drawing"
            >
              <PenTool className="h-3.5 w-3.5" />
              {t("taskDetail.showInDrawing", "Visa rummet i ritningen")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
