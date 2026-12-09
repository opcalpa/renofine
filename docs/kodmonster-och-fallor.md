# Kodmönster och UI-fällor, hela texten med kodexempel

Flyttat ur CLAUDE.md 2026-12-09, ordagrant. CLAUDE.md bär en rad per mönster.

## Shape Component Architecture

Shape components in `src/components/floormap/shapes/`:

```typescript
// All shapes implement ShapeComponentProps
interface ShapeComponentProps {
  shape: FloorMapShape;
  isSelected: boolean;
  onSelect: (evt?: KonvaEventObject<MouseEvent>) => void;
  onTransform: (updates: Partial<FloorMapShape>) => void;
  shapeRefsMap: Map<string, Konva.Node>;
}

// Extended props for shapes needing view context
interface ShapeWithViewProps extends ShapeComponentProps {
  viewState: { zoom: number; panX: number; panY: number };
  scaleSettings: { pixelsPerMm: number };
  projectSettings: { snapEnabled: boolean; showDimensions: boolean; unit: 'mm' | 'cm' | 'm' };
}
```

## Common Patterns

### Reading Store in Callbacks
```typescript
// GOOD - Fresh state, no dependencies
const handleClick = useCallback(() => {
  const shapes = useFloorMapStore.getState().shapes;
  // use shapes...
}, []);

// BAD - Stale closure
const shapes = useFloorMapStore(state => state.shapes);
const handleClick = useCallback(() => {
  // shapes might be stale!
}, [shapes]);
```

### Coordinate Conversion
```typescript
// Screen → World (mm)
const worldX = (screenX - panX) / zoom / pixelsPerMm;

// World (mm) → Screen (pixels)
const screenX = worldX * pixelsPerMm * zoom + panX;
```

### Error Handling
```typescript
const { data, error } = await supabase.from('shapes').select('*');
if (error) {
  console.error('Failed to load:', error);
  toast.error('Kunde inte ladda data');
  return;
}
```

### Sidlayout — every full page gets the container frame, NO exceptions
Every page-level view (a route, or a view that takes over a tab, like the
import review) wraps its content in the app's page frame:
```tsx
<div className="container py-4 md:py-8 …">
```
`container` is the app-wide standard (20+ pages use it — it centers and adds
horizontal padding). A page built as a bare `<div>` sits flush against the
viewport edges and reads as broken (the import review shipped that way,
2026-09-01). Checklist when creating ANY new page/full-tab view:
1. Root element: `container py-4 md:py-8` (or copy the exact frame from a
   neighboring page in the same tab).
2. Sticky footers span the container, not the viewport.
3. Compare side-by-side with an existing page at desktop AND mobile width
   before calling it done — the frame is the first thing that shows.

### Dialog width — use the `size` prop, NEVER `max-w-*` in className
`DialogContent` is a full-width bottom sheet on mobile and a centered card on
desktop, so its desktop width cap is a **responsive** `md:max-w-lg` in the base.
A plain `max-w-2xl` in `className` is unprefixed → at `md+` the base's
`md:max-w-lg` wins in the cascade and silently clips your dialog back to `lg`
(512px). This is the recurring "popup too narrow / cut off" bug.
```tsx
// GOOD — width via the size prop (emits a correctly md:-prefixed class)
<DialogContent size="4xl" className="max-h-[90vh] overflow-y-auto">

// BAD — unprefixed max-w is overridden by the base md:max-w-lg on desktop
<DialogContent className="max-w-4xl ...">   // renders at lg (512px), not 4xl
```
Since 2026-10-16 `DialogContent` also carries a plain/`sm:` `max-w-*` and
`max-h-*` in `className` to `md:` (`desktopCaps` in `ui/dialog.tsx`), so the ~30
old dialogs written that way are no longer clipped — but new code still uses
`size`. Sizes: `sm | md | lg | xl | 2xl | 3xl | 4xl | 5xl | 6xl | 7xl`. Same trap for
padding: to change the base `md:p-6`, use a `md:`-prefixed class (`md:p-0`).
Same trap for height: the base has `md:max-h-[85vh]`, so a tall dialog needs
`md:max-h-[…]` (the import dialog: `md:max-h-[calc(100vh-14rem)]` keeps its top
below the planner's bars, which sit above the dialog overlay).

### Button text that must wrap — put the class on the CHILD, not the Button
`Button`'s base carries `whitespace-nowrap`, so an option-card button with a
long hint runs off the right edge and the modal has to be scrolled sideways.
Adding `whitespace-normal` to the Button **does nothing**: Tailwind emits
`.whitespace-normal` before `.whitespace-nowrap` in the stylesheet, so at equal
specificity nowrap wins regardless of the order you write the classes in.
```tsx
// GOOD — a declaration on the child beats the inherited value outright
<Button className="h-auto justify-start py-4 text-left">
  <Icon className="shrink-0" />
  <span className="flex min-w-0 flex-col whitespace-normal">…</span>
</Button>

// BAD — same element, loses the cascade; text still refuses to wrap
<Button className="h-auto whitespace-normal py-4">…</Button>
```
`min-w-0` is the other half — a flex child will not wrap until it may shrink.
Same shape as the `max-w-*` trap above: **when a utility seems ignored, check
the emitted CSS order before adding `!important`.**

