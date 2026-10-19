/**
 * What a visitor does in the demo planner, measured once per visit
 * (guest-can-draw, "Mät, jaga inte"): started drawing, brought their own
 * drawing, opened 3D. `planner_home_gave_email` is sent by the save dialog.
 * Outside the demo nothing is sent.
 */
import { analytics, AnalyticsEvents } from '@/lib/analytics';

type HomeEvent = 'started' | 'imported_own' | 'opened_3d';

const EVENT: Record<HomeEvent, string> = {
  started: AnalyticsEvents.PLANNER_STARTED,
  imported_own: AnalyticsEvents.PLANNER_IMPORTED_OWN,
  opened_3d: AnalyticsEvents.PLANNER_OPENED_3D,
};

let inDemo = false;
const sent = new Set<HomeEvent>();

/** The planner on screen is the demo (FloorMapEditor says so). */
export function setPlannerHome(demo: boolean): void {
  inDemo = demo;
}

/** The demo cannot make plans or store files: what it offers says so. */
export const isPlannerHome = (): boolean => inDemo;

/** Sends the event the first time in a demo visit; says whether it did. */
export function homeEvent(name: HomeEvent, props?: Record<string, unknown>): boolean {
  if (!inDemo || sent.has(name)) return false;
  sent.add(name);
  analytics.capture(EVENT[name], props);
  return true;
}
