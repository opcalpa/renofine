/**
 * A detail's instruction to whoever builds it ("Förbered el i skåpet för fläkten"):
 * written here, drawn in the plan's margin with Visning → Instruktioner. Stored on the
 * shape (`notes`), one shape.update per edit, so one Ångra takes it back.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { Row } from './panelParts';

export function InstructionRow({ shape, open, onToggle }: { shape: FloorMapShape; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const current = shape.notes ?? '';
  const [value, setValue] = useState(current);
  useEffect(() => setValue(shape.notes ?? ''), [shape.id, shape.notes]);

  const commit = () => {
    const next = value.trim();
    if (next === current.trim()) return;
    execute('shape.update', { id: shape.id, updates: { notes: next || undefined } });
  };

  return (
    <Row
      id="object-instruction"
      label={t('objectDetails.instruction', 'Instruktion')}
      value={current.trim() ? current.trim().split('\n')[0] : t('objectDetails.noInstruction', 'ingen')}
      unset={!current.trim()}
      open={open}
      onToggle={onToggle}
    >
      <textarea
        className="min-h-[72px] w-full rounded-md border px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        placeholder={t('objectDetails.instructionPlaceholder', 'Till den som bygger, t.ex. "Förbered el i skåpet för fläkten"')}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        onBlur={commit}
        data-testid="object-instruction"
      />
      <p className="mt-1 text-xs text-gray-500">
        {t('objectDetails.instructionHint', 'Syns i ritningens marginal med Visning → Instruktioner, med en streckad linje hit.')}
      </p>
    </Row>
  );
}
