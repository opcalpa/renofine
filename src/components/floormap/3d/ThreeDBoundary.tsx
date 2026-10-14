import { Component, type ReactNode } from "react";
import { Box } from "lucide-react";
import i18n from "@/i18n/config";
import { Button } from "@/components/ui/button";
import { useFloorMapStore } from "../store";

interface Props {
  children: ReactNode;
}

/**
 * 3D that cannot start (no WebGL: an old computer, hardware acceleration off)
 * stays a 3D problem. It used to take the whole planner with it — tools,
 * 2D button and drawing gone until a reload (user test C-F10).
 */
export class ThreeDBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error("3D view failed:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center" data-testid="three-d-unavailable">
        <Box className="h-8 w-8 text-muted-foreground" strokeWidth={1.25} />
        <p className="text-sm font-medium">{i18n.t("floormap.threeDUnavailableTitle", "3D går inte att visa i den här webbläsaren")}</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          {i18n.t(
            "floormap.threeDUnavailableBody",
            "Ritningen är kvar som den var. 3D kräver grafikacceleration, som är avstängd eller saknas här."
          )}
        </p>
        <Button variant="outline" size="sm" onClick={() => useFloorMapStore.getState().setViewMode("floor")}>
          {i18n.t("floormap.threeDBackToPlan", "Tillbaka till ritningen")}
        </Button>
      </div>
    );
  }
}
