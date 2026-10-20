import { useTranslation } from 'react-i18next';

/** One line on a phone saying what the drawing can do here, and where drawing happens. */
export const PhoneViewNotice = () => {
  const { t } = useTranslation();
  return (
    <p
      className="pointer-events-none absolute inset-x-3 top-3 z-10 rounded-md border bg-background/95 px-3 py-2 text-center text-xs leading-snug text-gray-600"
      data-testid="phone-view-notice"
    >
      {t('floormap.phoneView', 'Dra för att flytta, nyp för att zooma, tryck på något för detaljer. Rita gör du på en dator.')}
    </p>
  );
};
