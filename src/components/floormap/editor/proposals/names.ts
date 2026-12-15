/** "Calles ritning", "Lars ritning", "Calle's drawing": a name as the owner of something. */
export function whose(name: string, lang: string): string {
  if (lang.startsWith('sv')) return /[sxz]$/i.test(name) ? name : `${name}s`;
  if (lang.startsWith('en')) return /s$/i.test(name) ? `${name}'` : `${name}'s`;
  return name;
}
