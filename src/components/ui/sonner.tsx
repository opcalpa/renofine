import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import { useSidePanelOpen } from "@/lib/sidePanel";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  // A details panel on the right (320 px) would otherwise sit under the toasts.
  const panelOpen = useSidePanelOpen();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className={`toaster group !bottom-20 md:!bottom-4 ${panelOpen ? "md:!right-[21rem]" : ""}`}
      position="bottom-right"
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
