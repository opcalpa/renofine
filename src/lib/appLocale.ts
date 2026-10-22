/**
 * The locale dates and numbers are written in: the app's language, never the browser's.
 * Formatting without a locale follows the browser, so a Swedish page in an English
 * browser wrote "5/18/2026" and "12,345 kr" (blind review 22 okt), also on the quote and
 * invoice a customer reads.
 */
import i18n from '@/i18n/config';

const REGION: Record<string, string> = { sv: 'sv-SE', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES' };

export function appLocale(): string {
  const lang = (i18n.resolvedLanguage || i18n.language || 'sv').slice(0, 2);
  return REGION[lang] ?? 'sv-SE';
}

/** A number for a PDF: the app's grouping, with a plain hyphen-minus (the PDF fonts lack U+2212). */
export function pdfNumber(n: number): string {
  return n.toLocaleString(appLocale()).replace(/−/g, '-').replace(/ /g, ' ');
}
