/**
 * A folder name a person typed, made safe as one storage path segment.
 * Storage refuses any key outside ASCII ("InvalidKey") — "Kvittolåda" could
 * never be created — so å/ä/ö fold to a/a/o and anything else unsafe goes.
 */
export function cleanFolderName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[/\\]+/g, "-")
    .replace(/[^A-Za-z0-9 ._()-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
}
