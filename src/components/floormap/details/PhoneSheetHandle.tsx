/**
 * On a phone a details panel is a sheet from the bottom, half the screen high, so the drawing stays
 * in sight above it (avskalningen 31 okt, granskning.md § 4). The handle on top lifts it to the full
 * height and lowers it again: a tap, or a swipe up or down. The height is one CSS variable on the
 * document, so every panel follows it and the choice holds from one panel to the next.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

const useSheet = create<{ tall: boolean; set: (tall: boolean) => void }>((set) => ({ tall: false, set: (tall) => set({ tall }) }));

export function PhoneSheetHandle() {
  const { t } = useTranslation();
  const tall = useSheet((s) => s.tall);
  const startY = useRef<number | null>(null);
  useEffect(() => {
    document.documentElement.style.setProperty('--rf-sheet-h', tall ? 'calc(100dvh - 3.5rem)' : '55dvh');
  }, [tall]);
  return (
    <button
      type="button"
      className="flex h-6 w-full shrink-0 touch-none items-center justify-center md:hidden"
      aria-label={tall ? t('phoneSheet.lower', 'Visa mer av ritningen') : t('phoneSheet.raise', 'Visa hela panelen')}
      aria-expanded={tall}
      data-testid="phone-sheet-handle"
      onPointerDown={(e) => {
        startY.current = e.clientY;
      }}
      onPointerUp={(e) => {
        const dy = startY.current === null ? 0 : e.clientY - startY.current;
        startY.current = null;
        useSheet.getState().set(dy < -20 ? true : dy > 20 ? false : !tall);
      }}
    >
      <span className="h-1 w-9 rounded-full bg-gray-300" />
    </button>
  );
}
