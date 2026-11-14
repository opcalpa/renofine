/**
 * The phone's "Lägg in planritningen" on the landing page opens the camera or the file picker
 * at once (ux-rond 13 nov: the button opened a role question and never asked for the plan).
 * The picked files wait here, in memory, until /start opens the new-project card with them.
 * Read once: take clears as it reads.
 */
let pending: File[] | null = null;

export function handLandingFiles(files: File[]): void {
  pending = files.length ? files : null;
}

export function takeLandingFiles(): File[] | null {
  const files = pending;
  pending = null;
  return files;
}
