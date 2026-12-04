/**
 * A legend row is a way in (Teckenförklaringen, dom 3 dec § 6.3, the grammar of 3 dec): hover lights what the row is
 * about and changes nothing; a click selects it and frames it, so the panel for several can change them all at once.
 */
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { calculateFitToContent } from '../canvas/utils/fitToContent';

const canvasSize = () => {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  return { width: canvas?.clientWidth || window.innerWidth, height: canvas?.clientHeight || window.innerHeight };
};

/** A row that is a way in: the pointer says so. */
export const REACH_CLASS = 'cursor-pointer rounded-md -mx-1 px-1 hover:bg-gray-50';

/** Select the shapes and frame them on the plan. */
export function showShapes(ids: string[]): void {
  const store = useFloorMapStore.getState();
  const shapes = store.shapes.filter((s) => ids.includes(s.id));
  if (!shapes.length) return;
  const { width, height } = canvasSize();
  const view = calculateFitToContent(shapes, width, height);
  if (view) store.setViewState(view);
  store.setSelectedShapeIds(shapes.map((s) => s.id));
  useEditorUiStore.getState().setLitShapeIds([]);
}

/** The props that make a legend row a way in. `ids` is read when the pointer arrives, so it is always fresh. */
export function reachProps(ids: () => string[], testId: string) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'data-testid': testId,
    onMouseEnter: () => useEditorUiStore.getState().setLitShapeIds(ids()),
    onMouseLeave: () => useEditorUiStore.getState().setLitShapeIds([]),
    onClick: () => showShapes(ids()),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') showShapes(ids());
    },
  };
}
