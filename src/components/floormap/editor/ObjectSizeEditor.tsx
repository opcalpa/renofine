/**
 * The plan's place for ObjectSizeFields: over the object, opened by a double-click on its size (SelectTool).
 */
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { objectPlacement } from './objects/objectModel';
import { ObjectSizeFields } from './ObjectSizeFields';

export const ObjectSizeEditor = () => {
  const id = useEditorUiStore((s) => s.objectSizeEditId);
  const shape = useFloorMapStore((s) => (id ? s.shapes.find((x) => x.id === id) : undefined));
  const view = useFloorMapStore((s) => s.viewState);
  if (!id || !shape) return null;
  const c = objectPlacement(shape).center;
  return (
    <div
      className="absolute z-30"
      style={{ left: c.x * view.zoom + view.panX, top: c.y * view.zoom + view.panY, transform: 'translate(-50%, -130%)' }}
    >
      <ObjectSizeFields id={id} onClose={() => useEditorUiStore.getState().setObjectSizeEditId(null)} />
    </div>
  );
};
