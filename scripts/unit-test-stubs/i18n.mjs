// The app's i18n config loads its locales with Vite's import.meta.glob, which
// Node has not got. Unit tests get the fallback text every t() call carries.
const i18n = {
  language: 'sv',
  resolvedLanguage: 'sv',
  t: (key, fallback, opts) => {
    const text = typeof fallback === 'string' ? fallback : typeof fallback?.defaultValue === 'string' ? fallback.defaultValue : key;
    const vars = typeof fallback === 'object' && fallback ? fallback : opts ?? {};
    return text.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ''));
  },
  changeLanguage: async () => {},
  on: () => {},
  off: () => {},
};
export default i18n;
