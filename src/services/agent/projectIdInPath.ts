/**
 * The project the page shows, read from the address. Renaida gets the project
 * from ProjectDetail only once it has loaded; a message typed before that must
 * still land in the project on screen, never in the fallback.
 */
export function projectIdInPath(pathname: string): string | null {
  const match = /^\/projects\/([^/?#]+)/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}
