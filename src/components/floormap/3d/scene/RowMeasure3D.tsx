/**
 * A measure in a 3D row (the wall's, the opening's): "Höjd 1 200", typed after a click (it looks like a button, so a
 * click that did nothing was a dead key: blind review 4 dec). A double-click still lands in the field. Enter keeps it, Esc and
 * leaving the field let go. `text` stands in for the number when the measure is a relation ("Till taket").
 */

import { useState } from 'react';

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

/** A measure in the row: "Höjd 1 200", typed after a click (Enter keeps it, Esc lets go). */
export function RowMeasure({ label, mm, title, testId, onCommit, text }: { label: string; mm: number; title: string; testId: string; onCommit: (mm: number) => void; text?: string }) {
  const [typing, setTyping] = useState(false);
  if (typing) {
    return (
      <span className="flex items-center gap-1 px-1">
        {label && <span className="text-gray-500">{label}</span>}
        <input
          data-testid={`${testId}-input`}
          autoFocus
          defaultValue={Math.round(mm)}
          inputMode="numeric"
          onFocus={(e) => e.currentTarget.select()}
          className="w-16 rounded-md border border-gray-300 px-1.5 py-0.5 text-right tabular-nums"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setTyping(false);
            if (e.key === 'Enter') {
              const v = parseInt(e.currentTarget.value, 10);
              if (Number.isFinite(v) && v >= 0 && v !== Math.round(mm)) onCommit(v);
              setTyping(false);
            }
          }}
          onBlur={() => setTyping(false)}
        />
      </span>
    );
  }
  return (
    <button type="button" data-testid={testId} title={title} className="rounded-md px-2 py-1 tabular-nums hover:bg-gray-100" onClick={() => setTyping(true)}>
      {label && <span className="text-gray-500">{label} </span>}{text ?? fmt(mm)}
    </button>
  );
}
