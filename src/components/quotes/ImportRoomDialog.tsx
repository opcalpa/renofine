import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { DoorOpen, Check } from "lucide-react";
import { usePriceList } from "@/lib/priceList";
import { drawnQuantities, type RoomQuantity } from "@/lib/drawnQuantities";

interface Room {
  id: string;
  name: string;
  dimensions: Record<string, unknown> | null;
}

export type { RoomQuantity } from "@/lib/drawnQuantities";

const fmt = (v: number) => v.toLocaleString("sv-SE", { maximumFractionDigits: 1 });

interface ImportRoomDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string | null;
  /** `quantity` is set when a quantity from the drawing was picked (golv, vägg, list) for the row. */
  onSelect: (roomId: string, areaSqm: number, roomName: string, quantity?: RoomQuantity) => void;
  /** Currently selected room ID — shows checkmark */
  selectedRoomId?: string;
  /** Every quantity of the room as its own row (the quote); without it the dialog offers one at a time. */
  onSelectAll?: (roomId: string, roomName: string, quantities: RoomQuantity[]) => void;
}

export function ImportRoomDialog({ open, onClose, projectId, onSelect, selectedRoomId, onSelectAll }: ImportRoomDialogProps) {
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
        <div className="space-y-1.5 max-h-[60dvh] overflow-y-auto">
          {rooms.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">{t("rooms.noRooms")}</p>
          )}
          {rooms.map((room) => {
            const area = (room.dimensions as Record<string, unknown>)?.area_sqm as number | undefined;
            const isSelected = room.id === selectedRoomId;
            // What the drawing gave the room: floor, wall and skirting, then each object sort in st.
            const drawn = drawnQuantities(room.dimensions, index, (key, fallback, vars) => t(key, fallback, vars));
            const quantities = drawn.filter((q) => q.kind === "work");
            const objects = drawn.filter((q) => q.kind === "object");
            const asRows: RoomQuantity[] = drawn.map(({ value, unit, unitPriceExVat, label }) => ({ value, unit, unitPriceExVat, label }));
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
                          onSelect(room.id, area ?? 0, room.name, { value: q.value, unit: q.unit, unitPriceExVat: q.unitPriceExVat, label: q.label });
                          onClose();
                        }}
                        className="rounded-md border px-2 py-0.5 text-xs tabular-nums hover:border-primary/50 hover:bg-primary/5"
                      >
                        {q.label} {fmt(q.value)} {q.unit === "m2" ? "m²" : "m"}
                      </button>
                    ))}
                  </div>
                )}
                {objects.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3 pl-14" data-testid="room-object-quantities">
                    <span className="text-[11px] text-muted-foreground">{t("quotes.roomQty.counted", "Räknat på ritningen:")}</span>
                    {objects.map((o) => (
                      <button
                        key={o.key}
                        type="button"
                        data-testid={`room-qty-obj-${o.key}`}
                        onClick={() => {
                          onSelect(room.id, area ?? 0, room.name, { value: o.value, unit: "st", unitPriceExVat: o.unitPriceExVat, label: o.label });
                          onClose();
                        }}
                        className="rounded-md border px-2 py-0.5 text-xs tabular-nums hover:border-primary/50 hover:bg-primary/5"
                      >
                        {o.label} {o.value} {t("quotes.roomQty.pcs", "st")}
                      </button>
                    ))}
                  </div>
                )}
                {onSelectAll && asRows.length > 1 && (
                  <div className="px-3 pb-3 pl-14">
                    <button
                      type="button"
                      data-testid="room-qty-all"
                      onClick={() => {
                        onSelectAll(room.id, room.name, asRows);
                        onClose();
                      }}
                      className="text-xs text-primary underline decoration-dotted underline-offset-2 hover:text-primary/80"
                    >
                      {t("quotes.roomQty.allAsRows", { count: asRows.length, defaultValue: "Lägg in alla {{count}} som egna rader" })}
                    </button>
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
