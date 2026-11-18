/**
 * A detail's instruction to whoever builds it ("Förbered el i skåpet för fläkten"):
 * written here, drawn in the plan's margin with Visning → Instruktioner. Stored on the
 * shape (`notes`), one shape.update per edit, so one Ångra takes it back.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { Row, usePanelReadOnly } from './panelParts';
import { updateRoomItemDetailForShape } from '../utils/roomItemLink';
import { InstructionPhotos } from './InstructionPhotos';

/** Write the note on the shape, unless it already says so (then no undo step is added). */
function saveNote(shapeId: string, text: string) {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === shapeId);
  if (!shape || (shape.notes ?? '').trim() === text) return;
  execute('shape.update', { id: shapeId, updates: { notes: text || undefined } });
  // An object's post carries it to the room's list and the worker's view; a room's or a wall's goes there from the shape.
  if (shape.type !== 'room' && shape.type !== 'wall') void updateRoomItemDetailForShape(shapeId, 'notes', text || null).catch(() => undefined);
}

export function InstructionRow({ shape, open, onToggle, placeholder }: { shape: FloorMapShape; open: boolean; onToggle: (id: string) => void; placeholder?: string }) {
  const { t } = useTranslation();
  const readOnly = usePanelReadOnly();
  const [value, setValue] = useState(shape.notes ?? '');
  useEffect(() => setValue(shape.notes ?? ''), [shape.id, shape.notes]);
  // A click on the plan closes the panel before the field loses focus (blind review 31 okt: the
  // designer's instruction was gone). What is typed is saved when the row leaves or changes object.
  const typed = useRef(value);
  typed.current = value;
  useEffect(() => {
    const id = shape.id;
    return () => saveNote(id, typed.current.trim());
  }, [shape.id]);

  const commit = () => saveNote(shape.id, value.trim());

  return (
    <Row
      id="object-instruction"
      label={t('objectDetails.instruction', 'Instruktion')}
      // Read only, the row opens to the whole text, so it carries all of it; editable, the first line is enough.
      value={value.trim() ? (readOnly ? value.trim() : value.trim().split('\n')[0]) : t('objectDetails.noInstruction', 'ingen')}
      unset={!value.trim()}
      open={open}
      onToggle={onToggle}
    >
      <textarea
        className="min-h-[72px] w-full rounded-md border px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        placeholder={placeholder ?? t('objectDetails.instructionPlaceholder', 'Till den som bygger, t.ex. "Förbered el i skåpet för fläkten"')}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        onBlur={commit}
        data-testid="object-instruction"
      />
      {!readOnly && <InstructionPhotos shape={shape} />}
      <p className="mt-1 text-xs text-gray-500">
        {t('objectDetails.instructionHint', 'Syns i ritningens marginal med Visning → Instruktioner, med en streckad linje hit, och hos hantverkaren.')}
      </p>
    </Row>
  );
}
