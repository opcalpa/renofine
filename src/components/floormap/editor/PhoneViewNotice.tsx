import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';

const CLOSED_KEY = 'rf.phoneViewNotice.closed';

function closedBefore(): boolean {
  try {
    return localStorage.getItem(CLOSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * One line on a phone saying what the drawing can do here, and where drawing happens. Shown until it
 * is closed, then never again on this phone: read once, it only covered the plan (avskalningen 31 okt).
 */
export const PhoneViewNotice = () => {
  const { t } = useTranslation();
  const [closed, setClosed] = useState(closedBefore);
  if (closed) return null;
  return (
    <div
      className="absolute inset-x-3 top-3 z-10 flex items-start gap-2 rounded-md border bg-background/95 py-2 pl-3 pr-1 text-xs leading-snug text-gray-600"
      data-testid="phone-view-notice"
    >
      <p className="flex-1 text-center">
        {t('floormap.phoneView', 'Dra för att flytta, nyp för att zooma, tryck på något för detaljer. Rita gör du på en dator.')}
      </p>
      <button
        type="button"
        className="-my-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-gray-500 hover:text-gray-900"
        aria-label={t('phoneSheet.closeNotice', 'Stäng, visas inte igen')}
        data-testid="phone-view-notice-close"
        onClick={() => {
          setClosed(true);
          try {
            localStorage.setItem(CLOSED_KEY, '1');
          } catch {
            // Private window: closed for now, back next time.
          }
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
