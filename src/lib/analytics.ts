/**
 * Analytics service using PostHog
 *
 * Usage:
 *   import { analytics } from '@/lib/analytics';
 *   analytics.capture('event_name', { property: 'value' });
 *
 * Events are only sent if VITE_POSTHOG_KEY is configured.
 * All tracking is anonymous by default (no PII).
 */

import posthog from "posthog-js";

interface GtagWindow extends Window {
  gtag?: (...args: unknown[]) => void;
}

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const IS_PRODUCTION = import.meta.env.PROD;

// Sant först när init() gått hela vägen. Nyckelns existens räcker INTE som
// grind: init() hoppar över sig själv i embed-ramen (/embed/*), och utan den
// här flaggan skulle capture/identify/reset ändå tala med en oinitierad
// PostHog-instans. Grinden hör hemma på ETT ställe — den som vet om mätningen
// ska köra alls.
let posthogReady = false;

// Current user id (set on identify), so activation fires once PER USER, not per
// device/session. Cleared on logout.
let currentUserId: string | null = null;

// Event names as constants for type safety and consistency
export const AnalyticsEvents = {
  // Onboarding & Activation
  ONBOARDING_STARTED: "onboarding_started",
  ONBOARDING_STEP_VIEWED: "onboarding_step_viewed",
  ONBOARDING_STEP_COMPLETED: "onboarding_step_completed",
  ONBOARDING_COMPLETED: "onboarding_completed",
  ONBOARDING_DISMISSED: "onboarding_dismissed",

  // Project lifecycle
  PROJECT_CREATED: "project_created",
  PROJECT_OPENED: "project_opened",
  PROJECT_DELETED: "project_deleted",

  // Room management
  ROOM_CREATED: "room_created",
  ROOM_DRAWN: "room_drawn",
  ROOM_DETAILS_VIEWED: "room_details_viewed",
  ROOM_DETAILS_UPDATED: "room_details_updated",

  // Canvas / Space Planner
  CANVAS_OPENED: "canvas_opened",
  CANVAS_TOOL_USED: "canvas_tool_used",
  CANVAS_SHAPE_CREATED: "canvas_shape_created",
  CANVAS_VIEW_CHANGED: "canvas_view_changed",

  // Tasks
  TASK_CREATED: "task_created",
  TASK_COMPLETED: "task_completed",
  TASK_ASSIGNED: "task_assigned",

  // Purchases / Materials
  PURCHASE_ORDER_CREATED: "purchase_order_created",
  RECEIPT_CAPTURED: "receipt_captured",
  // guest-can-draw: a demo visitor started drawing, brought their own drawing, opened 3D,
  // gave an e-mail address to keep the drawing.
  PLANNER_STARTED: "planner_home_started",
  PLANNER_IMPORTED_OWN: "planner_home_imported_own",
  PLANNER_OPENED_3D: "planner_home_opened_3d",
  PLANNER_GAVE_EMAIL: "planner_home_gave_email",
  RECEIPT_ANALYZED: "receipt_analyzed",

  // Collaboration
  TEAM_MEMBER_INVITED: "team_member_invited",
  COMMENT_ADDED: "comment_added",

  // Files
  FILE_UPLOADED: "file_uploaded",
  PHOTO_TAKEN: "photo_taken",

  // Navigation & Engagement
  TAB_VIEWED: "tab_viewed",
  FEATURE_USED: "feature_used",
  HELP_BOT_OPENED: "help_bot_opened",
  FEEDBACK_SUBMITTED: "feedback_submitted",

  // Renaida agent (capture → propose → confirm). Sensor layer for the learning loop.
  RENAIDA_PROPOSED: "renaida_proposed",
  RENAIDA_APPLIED: "renaida_applied",
  RENAIDA_CORRECTED: "renaida_corrected",
  RENAIDA_UNDONE: "renaida_undone",
  RENAIDA_DISMISSED: "renaida_dismissed",
  RENAIDA_AUTONOMY_CHANGED: "renaida_autonomy_changed",
  RENAIDA_SUGGESTED: "renaida_suggested",

  // Renaida-led project creation (Phase 3 funnel). Measures the conversational
  // dialog's drop-off and lets us compare it against the guided free-text flow
  // all the way to `activation_reached` (both flows tag `project_created` with
  // `creation_method`).
  RENAIDA_PROJECT_STARTED: "renaida_project_started",
  RENAIDA_PROJECT_DESCRIBE_USED: "renaida_project_describe_used",
  GUEST_KEPT_FILES: "guest_kept_files",
  // The guest project's wall (beslut 4 nov): shown at a moment of loss (save, start, ask for quotes), and
  // the address given. The funnel to watch: guest project created → wall shown → email given.
  GUEST_WALL_SHOWN: "guest_wall_shown",
  GUEST_WALL_EMAIL_GIVEN: "guest_wall_email_given",
  // Foton fyller rummet: per room, how many of the photos' rows were kept, unticked, changed, removed, and
  // what was added by hand, by kind and library id. Never the photo or any text: where the model misses.
  ROOM_PHOTOS_CONFIRMED: "room_photos_confirmed",
  RENAIDA_PROJECT_ADDONS_SHOWN: "renaida_project_addons_shown",
  RENAIDA_PROJECT_CRITIC_SHOWN: "renaida_project_critic_shown",
  RENAIDA_PROJECT_COMPLETED: "renaida_project_completed",
  RENAIDA_PROJECT_ABANDONED: "renaida_project_abandoned",
  RENAIDA_QUOTE_OFFER: "renaida_quote_offer",
  RENAIDA_ACCEPT_NEWS: "renaida_accept_news",

  // Quotes
  QUOTE_CREATED: "quote_created",
  QUOTE_SENT: "quote_sent",
  QUOTE_ACCEPTED: "quote_accepted",
  QUOTE_VIEWED_BY_CLIENT: "quote_viewed_by_client",

  // Invoices
  INVOICE_CREATED: "invoice_created",
  INVOICE_SENT: "invoice_sent",

  // Auth
  SIGNUP_COMPLETED: "signup_completed",

  // Activation — fired ONCE per user the first time they cross into real value
  // (see VALUE_EVENTS). Turns "signed up" into a measurable "actually used it".
  ACTIVATION_REACHED: "activation_reached",

  // The renovation plan — the surplus a guest sees BEFORE creating an account.
  // The funnel to watch is guest_plan_shown → signup_completed; the baseline it
  // replaces was 36 guests finishing the wizard and 0 creating an account.
  GUEST_PLAN_SHOWN: "guest_plan_shown",
  GUEST_PLAN_CTA_CLICKED: "guest_plan_cta_clicked",
  GUEST_INTENT_SUBMITTED: "guest_intent_submitted",

  // Folder ingest ("släpp din mapp") — the desktop migration wedge.
  FOLDER_DROP_STARTED: "folder_drop_started",
  FOLDER_DROP_ROUTED: "folder_drop_routed",
  FOLDER_INGEST_PROPOSED: "folder_ingest_proposed",

  // Drawings into the planner: which door, what the reader said, what was clicked.
  // The three together answer "did the suggestion lead, or did people take the other button?"
  DRAWING_IMPORT_STARTED: "drawing_import_started",
  DRAWING_IMPORT_READ: "drawing_import_read",
  DRAWING_IMPORT_CHOSEN: "drawing_import_chosen",
  DRAWING_IMPORT_ANSWERED: "drawing_import_answered",

  // Errors (supplement to Sentry)
  ERROR_BOUNDARY_TRIGGERED: "error_boundary_triggered",

  // Field reports — the worker link. `parts` is what the server understood,
  // and seconds_to_answer is the number that says whether the builder
  // actually got faster; everything else here is a vanity count.
  FIELD_REPORT_SENT: "field_report_sent",
  // How often the safety net is actually used. A high rate means the reading
  // is wrong too often; zero means the ten seconds cost nothing.
  FIELD_REPORT_RETRACTED: "field_report_retracted",
  FIELD_REPORT_ANSWERED: "field_report_answered",
  WORKER_ACKNOWLEDGED: "worker_acknowledged",

  // Dela ritningen som en länk: made by the owner, opened by anyone, and whether the visitor goes on to draw.
  PLAN_LINK_CREATED: "plan_link_created",
  PLAN_LINK_OPENED: "plan_link_opened",
  PLAN_LINK_CTA_CLICKED: "plan_link_cta_clicked",
  PLAN_LINK_PROPOSED: "plan_link_proposed",
  PLAN_LINK_COPIED: "plan_link_copied",
  PLAN_PROPOSAL_DECIDED: "plan_proposal_decided",
} as const;

/**
 * The first of these a user fires marks activation (empty account → real value).
 * Chosen from the drop-off analysis: signups complete onboarding but rarely take
 * a first meaningful action. One of these = they crossed that gap.
 */
const VALUE_EVENTS: ReadonlySet<string> = new Set<string>([
  "task_created",
  "renaida_applied",
  "receipt_analyzed",
  "team_member_invited",
]);

export type AnalyticsEvent =
  (typeof AnalyticsEvents)[keyof typeof AnalyticsEvents];

/**
 * How a project was created — set as `creation_method` on `project_created` so
 * PostHog can break the activation funnel down by entry flow (e.g. does the
 * Renaida dialog convert to `activation_reached` better than the guided wizard?).
 */
export const ProjectCreationMethod = {
  RENAIDA_DIALOG: "renaida_dialog",
  GUIDED_WIZARD: "guided_wizard",
  MANUAL: "manual",
  QUICK_PLAN: "quick_plan",
} as const;

export type ProjectCreationMethod =
  (typeof ProjectCreationMethod)[keyof typeof ProjectCreationMethod];

interface AnalyticsService {
  init: () => void;
  identify: (userId: string, traits?: Record<string, unknown>) => void;
  capture: (event: AnalyticsEvent | string, properties?: Record<string, unknown>) => void;
  reset: () => void;
  setPersonProperties: (properties: Record<string, unknown>) => void;
  isEnabled: () => boolean;
}

/**
 * Initialize PostHog analytics
 * Call this once at app startup (in main.tsx)
 */
function init(): void {
  // Embedded demos (/embed/*) sit in an iframe on carlpalmquist.com. Their page views would
  // otherwise count as renofine.com visits in the shared PostHog project — every portfolio
  // visitor inflating product traffic. No analytics in the frame.
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/embed/")) return;
  if (!POSTHOG_KEY) {
    if (!IS_PRODUCTION) {
      console.log("[Analytics] PostHog disabled (no VITE_POSTHOG_KEY)");
    }
    return;
  }

  posthog.init(POSTHOG_KEY, {
    api_host: "https://eu.i.posthog.com",

    // Capture page views automatically
    capture_pageview: true,
    capture_pageleave: true,

    // Auto-capture clicks, form submissions, etc.
    autocapture: true,

    // Session recording (like Hotjar)
    disable_session_recording: false,
    session_recording: {
      // Mask all text inputs for privacy
      maskAllInputs: true,
      // Don't record passwords, credit cards, etc. Email is masked in replays so
      // it stays in analytics (person roster) but not in raw session recordings.
      maskInputOptions: {
        password: true,
        email: true,
        text: false,
      },
    },

    // Don't track users who have Do Not Track enabled
    respect_dnt: true,

    // Persistence
    persistence: "localStorage+cookie",

    // Load recording and other features only when needed
    loaded: (posthog) => {
      // Optionally disable in development
      if (!IS_PRODUCTION) {
        // posthog.opt_out_capturing(); // Uncomment to disable in dev
      }
    },
  });

  posthogReady = true;

  if (!IS_PRODUCTION) {
    console.log("[Analytics] PostHog initialized");
  }
}

/**
 * Identify a user (call after login)
 * @param userId - The user's unique ID (from Supabase auth)
 * @param traits - Optional user properties (role, plan, etc.)
 */
function identify(userId: string, traits?: Record<string, unknown>): void {
  currentUserId = userId;
  if (!posthogReady) return;

  posthog.identify(userId, traits);
}

/**
 * Fire `activation_reached` the first time a user does a value action. Guarded
 * per user in localStorage so it fires exactly once (and never re-fires for a
 * returning user). Safe no-op if storage is unavailable.
 */
function maybeTrackActivation(triggerEvent: string): void {
  if (!VALUE_EVENTS.has(triggerEvent)) return;
  const key = `renofine.activation.${currentUserId ?? "anon"}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, new Date().toISOString());
  } catch {
    // Private mode / storage blocked — skip the guard rather than throw.
    return;
  }
  capture(AnalyticsEvents.ACTIVATION_REACHED, { trigger: triggerEvent });
}

/**
 * Track an event
 * @param event - Event name (use AnalyticsEvents constants)
 * @param properties - Optional event properties
 */
function capture(
  event: AnalyticsEvent | string,
  properties?: Record<string, unknown>
): void {
  // Send to PostHog if it actually started (never inside the embed frame)
  if (posthogReady) {
    posthog.capture(event, properties);
  }

  // Send to GA4 if gtag is available
  if (typeof window !== "undefined" && (window as GtagWindow).gtag) {
    (window as GtagWindow).gtag("event", event, properties);
  }

  // Derive the one-time activation milestone from value actions (no call sites
  // to touch — every existing value event flows through here).
  maybeTrackActivation(event);
}

/**
 * Reset analytics (call on logout)
 * Clears user identification and starts a new anonymous session
 */
function reset(): void {
  currentUserId = null;
  if (!posthogReady) return;

  posthog.reset();
}

/**
 * Set properties on the current user
 * @param properties - User properties to set
 */
function setPersonProperties(properties: Record<string, unknown>): void {
  if (!posthogReady) return;

  posthog.setPersonProperties(properties);
}

/**
 * Check if analytics is enabled
 */
function isEnabled(): boolean {
  return posthogReady || (typeof window !== "undefined" && !!(window as GtagWindow).gtag);
}

export const analytics: AnalyticsService = {
  init,
  identify,
  capture,
  reset,
  setPersonProperties,
  isEnabled,
};

export default analytics;
