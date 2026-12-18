/**
 * Is a modal open over the drawing (a dialog, an alert, an open menu)? Then the drawing's shortcuts wait: Cmd+Z behind
 * "Ta bort allt på planen?" silently undid a change nobody could see (nattvandraren 18 dec). Radix makes the page
 * behind a modal layer unclickable with `pointer-events: none` on body, and only then; a side panel or a popover
 * leaves it, so Cmd+D in the details panel keeps working (planner-cad-basics-polish).
 */
export function modalOpen(): boolean {
  return typeof document !== 'undefined' && document.body?.style.pointerEvents === 'none';
}
