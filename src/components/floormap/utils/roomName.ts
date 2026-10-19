/**
 * A room the editor numbered itself ("Rum 6") is shown in the reader's
 * language ("Room 6"). The stored name stays as it is; a name someone typed
 * is never translated.
 */
const NUMBERED = /^Rum (\d+)$/;

type T = (key: string, fallback: string, opts?: Record<string, unknown>) => string;

export function displayRoomName(name: string, t: T): string {
  const m = name.match(NUMBERED);
  return m ? t('floormap.roomNumbered', 'Rum {{n}}', { n: m[1] }) : name;
}

/** A name that ends in its number ("Rum 6", "Room 6", "Sovrum 2"): the number is taken. */
const TRAILING_NUMBER = /^\p{L}+ (\d+)$/u;

/**
 * The lowest numbers no room on the plan carries yet, one per call: "11 rum" are Rum 1–11,
 * not Rum 7 and Rum 17 because the reader or the wall graph counted something else.
 */
export function freeRoomNumbers(names: (string | undefined | null)[]): () => number {
  const taken = new Set<number>();
  for (const n of names) {
    const m = n?.trim().match(TRAILING_NUMBER);
    if (m) taken.add(Number(m[1]));
  }
  let next = 1;
  return () => {
    while (taken.has(next)) next++;
    taken.add(next);
    return next;
  };
}
