// Tab in an editable table: the cell saves itself and the next one opens, like a spreadsheet.
// Cells (the input while editing, the button otherwise) carry data-edit-cell; order is DOM order.
export function openNeighbourCell(from: HTMLElement, step: 1 | -1): void {
  const table = from.closest("table");
  if (!table) return;
  const visible = () =>
    Array.from(table.querySelectorAll<HTMLElement>("[data-edit-cell]")).filter((el) => el.offsetParent !== null);
  const target = visible().indexOf(from) + step;
  if (target < 0) return;
  requestAnimationFrame(() => visible()[target]?.click());
}
