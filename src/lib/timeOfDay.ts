/**
 * The part of the day a greeting says, one rule for every greeting (start page, dashboard, Renaida): three used to
 * disagree, so at 00:53 the start page said good night and Renaida good morning (nattsvep).
 */
export type TimeOfDay = "night" | "morning" | "afternoon" | "evening";

export function timeOfDay(hour: number = new Date().getHours()): TimeOfDay {
  if (hour < 5) return "night";
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}
