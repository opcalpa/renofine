import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * Desktop width of a dialog. Prefer this prop over a `max-w-*` class in
 * `className` (a plain one is carried to desktop by `desktopCaps` below).
 *
 * Why: the mobile layout is a full-width bottom sheet, so the desktop cap is a
 * *responsive* `md:max-w-lg` in the base. A plain `max-w-2xl` in `className` is
 * unprefixed, so at `md+` the base's `md:max-w-lg` wins and silently clips your
 * dialog back to `lg` (the recurring "why is my popup too narrow / cut off"
 * bug). The `size` prop emits a correctly `md:`-prefixed class that overrides
 * the base — and keeps mobile full-width. (Same trap exists for padding: use a
 * `md:`-prefixed class if you need to change `p-6`.)
 */
export type DialogSize = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl" | "5xl" | "6xl" | "7xl";

const DIALOG_SIZE: Record<DialogSize, string> = {
  sm: "md:max-w-sm",
  md: "md:max-w-md",
  lg: "md:max-w-lg",
  xl: "md:max-w-xl",
  "2xl": "md:max-w-2xl",
  "3xl": "md:max-w-3xl",
  "4xl": "md:max-w-4xl",
  "5xl": "md:max-w-5xl",
  "6xl": "md:max-w-6xl",
  "7xl": "md:max-w-7xl",
};

/**
 * A caller's plain `max-w-4xl` (or `sm:max-w-md`, `max-h-[90dvh]`) means "this
 * wide": carry it to `md:` too, so it replaces the base's `md:max-w-lg` /
 * `md:max-h-[85vh]` instead of losing to them on desktop. Dozens of dialogs
 * were written that way and all rendered 512 px wide.
 */
const desktopCaps = (className?: string) => {
  if (!className) return className;
  const classes = className.split(/\s+/);
  const extra: string[] = [];
  for (const prop of ["max-w-", "max-h-"]) {
    if (classes.some((c) => c.replace(/^!/, "").startsWith(`md:${prop}`))) continue;
    const plain = [...classes].reverse().find((c) => c.startsWith(prop) || c.startsWith(`sm:${prop}`));
    if (plain) extra.push(`md:${plain.replace(/^sm:/, "")}`);
  }
  return extra.length ? `${className} ${extra.join(" ")}` : className;
};

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { size?: DialogSize; overlayClassName?: string }
>(({ className, children, size, overlayClassName, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay className={overlayClassName} />
    <DialogPrimitive.Content
      ref={ref}
      aria-describedby={undefined}
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 grid w-full max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border/60 bg-card p-4 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom md:inset-auto md:left-[50%] md:top-[50%] md:translate-x-[-50%] md:translate-y-[-50%] md:max-w-lg md:max-h-[85vh] md:rounded-[14px] md:p-6 md:data-[state=closed]:zoom-out-95 md:data-[state=open]:zoom-in-95 md:data-[state=closed]:slide-out-to-left-1/2 md:data-[state=closed]:slide-out-to-top-[48%] md:data-[state=open]:slide-in-from-left-1/2 md:data-[state=open]:slide-in-from-top-[48%]",
        // `size` wins over the base md:max-w-lg (twMerge dedupes same modifier);
        // placed before className so a caller can still override if truly needed.
        size && DIALOG_SIZE[size],
        desktopCaps(className),
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity data-[state=open]:bg-accent data-[state=open]:text-muted-foreground hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left pb-4 border-b border-border/60", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 pt-4 border-t border-border/60 bg-muted/30 -mx-4 md:-mx-6 px-4 md:px-6 -mb-4 md:-mb-6 pb-4 md:pb-5 rounded-b-[14px]", className)} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-xl font-display font-normal leading-tight tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
