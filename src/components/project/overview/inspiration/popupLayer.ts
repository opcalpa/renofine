import { createContext } from "react";

/**
 * How high the photo section's menus and dialogs sit. On Översikt the defaults (z-50) are right; inside the planner's
 * Moodboard, which sits above the planner's own bar (z-60), they must sit above the board, or they open behind it.
 */
export const PopupLayer = createContext<{ content: string; overlay: string }>({ content: "", overlay: "" });
