// What the user changed by hand in a Renaida proposal before confirming, and
// the action with those values in place. Pure, so it is unit-tested.
import type { ProposalAction } from "./types";

export type ValueEdit = Partial<{
  progress: number;
  hours: number;
  item: string;
  quantity: number | null;
  unit: string;
  title: string;
  text: string;
}>;

const EDITABLE = new Set<ProposalAction["type"]>(["set_progress", "log_time", "create_purchase", "create_task", "add_note"]);

export const isValueEditable = (action: ProposalAction) => EDITABLE.has(action.type);

/** The action with the user's values in place. An empty text keeps the original. */
export function applyValueEdit(action: ProposalAction, edit: ValueEdit | undefined): ProposalAction {
  if (!edit) return action;
  const text = (v: string | undefined, fallback: string) => (v !== undefined && v.trim() ? v.trim() : fallback);
  switch (action.type) {
    case "set_progress": {
      if (edit.progress === undefined) return action;
      // A status the router set (e.g. "completed") belonged to its number; the
      // apply step derives "awaiting_review" again when the user keeps 100.
      const { status: _status, ...rest } = action;
      return { ...rest, progress: Math.max(0, Math.min(100, Math.round(edit.progress))) };
    }
    case "log_time":
      return edit.hours !== undefined && edit.hours > 0 ? { ...action, hours: edit.hours } : action;
    case "create_purchase": {
      const quantity = edit.quantity === undefined ? action.quantity : edit.quantity && edit.quantity > 0 ? edit.quantity : undefined;
      const unit = edit.unit !== undefined ? edit.unit.trim() || undefined : action.unit;
      return { ...action, item: text(edit.item, action.item), quantity, unit };
    }
    case "create_task":
      return { ...action, title: text(edit.title, action.title) };
    case "add_note":
      return { ...action, text: text(edit.text, action.text) };
    default:
      return action;
  }
}
