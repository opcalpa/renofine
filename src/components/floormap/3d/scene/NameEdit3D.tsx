/**
 * A selected thing's name over it in 3D, written over by a click (Carl 10 dec: "döpa om direkt ... egna objekt, ex. till
 * nattduksbord"). One field for a single thing and for a whole furniture, so both read and behave the same.
 * Enter or leaving the field keeps it; Esc leaves the name as it was.
 */
import { useRef, useState } from 'react';

interface Props {
  name: string;
  onRename?: (next: string) => void;
  title?: string;
  /** e2e: `${testId}-edit` on the name, `${testId}-input` while typing. */
  testId: string;
}

export function NameEdit3D({ name, onRename, title, testId }: Props) {
  const [renaming, setRenaming] = useState(false);
  const cancelled = useRef(false);
  if (!onRename) return <>{name}</>;
  if (renaming) {
    return (
      <input
        autoFocus
        defaultValue={name}
        data-testid={`${testId}-input`}
        className="pointer-events-auto w-40 rounded border border-blue-300 bg-white px-1 text-center text-[11px] text-gray-800 outline-none"
        onFocus={(e) => e.currentTarget.select()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const next = e.currentTarget.value.trim();
          if (!cancelled.current && next && next !== name) onRename(next);
          cancelled.current = false;
          setRenaming(false);
        }}
      />
    );
  }
  return (
    <span
      data-testid={`${testId}-edit`}
      title={title}
      className="pointer-events-auto cursor-text border-b border-dashed border-blue-300 hover:border-blue-600"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        setRenaming(true);
      }}
    >
      {name}
    </span>
  );
}
