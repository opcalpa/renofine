import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import { useSidePanelOpen, useToastsAtTopActive } from "@/lib/sidePanel";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  // A details panel on the right (320 px) would otherwise sit under the toasts.
  const panelOpen = useSidePanelOpen();
  // In the planner: top centre, under the top bar (and the demo banner), clear of the canvas controls.
  const atTop = useToastsAtTopActive();
  // Bottom right: beside Renaida's bubble in the corner (and above it on a phone), never under it
  // (blind review 22 okt).

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className={atTop ? "toaster group !top-[6.5rem]" : `toaster group !bottom-36 md:!bottom-4 ${panelOpen ? "md:!right-[25rem]" : "md:!right-24"}`}
      position={atTop ? "top-center" : "bottom-right"}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
