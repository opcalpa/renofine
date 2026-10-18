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
