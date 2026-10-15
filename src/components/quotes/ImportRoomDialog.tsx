import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { DoorOpen, Check } from "lucide-react";
import { usePriceList } from "@/lib/priceList";
import { priceOf, type WorkKey } from "@/lib/priceListCore";

interface Room {
  id: string;
  name: string;
  dimensions: Record<string, unknown> | null;
}

export interface RoomQuantity {
  value: number;
  unit: "m2" | "m";
  /** The firm's price for this work (prislistan), ex moms; null when it has none. */
  unitPriceExVat: number | null;
}

/** What the planner wrote to `dimensions.takeoff` (roomTableSync). */
interface DrawnTakeoff {
  floor_sqm?: number;
  wall_net_sqm?: number;
  skirting_m?: number;
}

const fmt = (v: number) => v.toLocaleString("sv-SE", { maximumFractionDigits: 1 });

interface ImportRoomDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string | null;
  /** `quantity` is set when a quantity from the drawing was picked (golv, vägg, list) for the row. */
  onSelect: (roomId: string, areaSqm: number, roomName: string, quantity?: RoomQuantity) => void;
  /** Currently selected room ID — shows checkmark */
  selectedRoomId?: string;
}

export function ImportRoomDialog({ open, onClose, projectId, onSelect, selectedRoomId }: ImportRoomDialogProps) {
  const { t } = useTranslation();
  const [rooms, setRooms] = useState<Room[]>([]);
  // The quote is a professional's page: the list is read whenever the dialog opens.
  const { index } = usePriceList(projectId, open && !!projectId);

  useEffect(() => {
    if (!open || !projectId) return;
    supabase
      .from("rooms")
      .select("id, name, dimensions")
      .eq("project_id", projectId)
      .then(({ data }) => {
        if (data) setRooms(data as Room[]);
      });
  }, [open, projectId]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DoorOpen className="h-4 w-4 text-muted-foreground" />
            {t("quotes.selectRoom")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {rooms.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">{t("rooms.noRooms")}</p>
          )}
          {rooms.map((room) => {
            const area = (room.dimensions as Record<string, unknown>)?.area_sqm as number | undefined;
            const isSelected = room.id === selectedRoomId;
            const takeoff = (room.dimensions as Record<string, unknown> | null)?.takeoff as DrawnTakeoff | undefined;
            const quantities = [
              { key: "floor", work: "floor_sqm" as WorkKey, label: t("quotes.roomQty.floor", "Golv"), value: takeoff?.floor_sqm, unit: "m2" as const },
              { key: "wall", work: "wall_sqm" as WorkKey, label: t("quotes.roomQty.wall", "Vägg"), value: takeoff?.wall_net_sqm, unit: "m2" as const },
              { key: "skirting", work: "skirting_m" as WorkKey, label: t("quotes.roomQty.skirting", "List"), value: takeoff?.skirting_m, unit: "m" as const },
            ].filter((q): q is typeof q & { value: number } => typeof q.value === "number" && q.value > 0);
            return (
              <div
                key={room.id}
                className={`rounded-xl border transition-colors ${
                  isSelected ? "border-primary bg-primary/5" : "border-border/50 hover:border-primary/30"
                }`}
              >
                <button
                  className="w-full text-left rounded-xl p-3 flex items-center gap-3 hover:bg-accent/50"
                  onClick={() => {
                    onSelect(room.id, area ?? 0, room.name);
                    onClose();
                  }}
                >
                  {isSelected ? (
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Check className="h-4 w-4 text-primary" />
                    </div>
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                      <DoorOpen className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <span className={`text-sm font-medium ${isSelected ? "text-primary" : ""}`}>{room.name}</span>
                    {area != null && area > 0 && (
                      <span className="block text-xs text-muted-foreground">{area} m²</span>
                    )}
                  </div>
                </button>
                {quantities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3 pl-14" data-testid="room-quantities">
                    <span className="text-[11px] text-muted-foreground">{t("quotes.roomQty.useAs", "Antal ur ritningen:")}</span>
                    {quantities.map((q) => (
                      <button
                        key={q.key}
                        type="button"
                        data-testid={`room-qty-${q.key}`}
                        onClick={() => {
                          onSelect(room.id, area ?? 0, room.name, { value: q.value, unit: q.unit, unitPriceExVat: priceOf(index, "work", q.work) });
                          onClose();
                        }}
                        className="rounded-md border px-2 py-0.5 text-xs tabular-nums hover:border-primary/50 hover:bg-primary/5"
                      >
                        {q.label} {fmt(q.value)} {q.unit === "m2" ? "m²" : "m"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
