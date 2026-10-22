/**
 * The line at the top of the plan while revision clouds are shown: since which revision, and
 * what changed in words ("1 ny dörr, 1 vägg flyttad"). Stäng hides the clouds. For a viewer it
 * reads "Ändrat sedan du senast såg ritningen".
 */

import { useTranslation } from 'react-i18next';
import { describeChanges, shortDate } from './planVersions';
import { useShownChanges, useVersionsStore } from './versionsStore';
import { RevMark } from './RevMark';

export function ChangesBanner() {
  const { t, i18n } = useTranslation();
  const shown = useShownChanges();
  if (!shown) return null;
  const words = describeChanges(shown.changes, (key, o) => t(key, o));
  const date = shortDate(shown.from.createdAt, i18n.language);
  const text =
    shown.changes.length === 0
      ? t('planVersions.bannerNone', 'Inget har ändrats sedan rev {{rev}} ({{date}}).', { rev: shown.from.rev, date })
      : shown.to
        ? t('planVersions.bannerTo', 'Ändrat från rev {{from}} till rev {{to}}: {{changes}}', { from: shown.from.rev, to: shown.to.rev, changes: words })
        : shown.sinceLastSeen
          ? t('planVersions.bannerSinceSeen', 'Ändrat sedan du senast såg ritningen (rev {{rev}}, {{date}}): {{changes}}', { rev: shown.from.rev, date, changes: words })
          : t('planVersions.banner', 'Ändrat sedan rev {{rev}} ({{date}}): {{changes}}', { rev: shown.from.rev, date, changes: words });

  return (
    <div
      className="absolute left-1/2 top-3 z-30 flex w-max max-w-[min(36rem,calc(100%-1.5rem))] -translate-x-1/2 items-start gap-2 rounded-md border bg-white/95 px-3 py-1.5 text-xs text-gray-800 shadow-sm backdrop-blur"
      data-testid="versions-banner"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <RevMark rev={shown.rev} />
      <span className="min-w-0 leading-snug">{text}</span>
      <button
        type="button"
        onClick={() => useVersionsStore.getState().hideChanges()}
        className="shrink-0 rounded px-1.5 text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline"
        title={t('planVersions.closeHint', 'Döljer molnen. Ritningen ändras inte.')}
        data-testid="versions-banner-close"
      >
        {t('planVersions.close', 'Stäng')}
      </button>
    </div>
  );
}
