export type StageTab = "drawing" | "rooms" | "budget" | "purchases" | "customer";
export type StageTarget = { tab: StageTab; view?: "floor" | "elevation" | "3d" };

export interface TourStep {
  key: "plan" | "budget" | "purchases" | "customer";
  target: StageTarget;
  /** The scene's tabs that belong to this step: a click there moves the mark in the list. */
  tabs: StageTab[];
  title: string;
  body: string;
  /** One thing to do in the locked scene, checked against it: only what actually works there. */
  tryIt: string;
}

/**
 * The four parts of a renovation, in the order they happen (drawing → budget → purchases → the client),
 * shown beside the scene on a computer and as a list under the picture on a phone.
 */
export const TOUR_STEPS: TourStep[] = [
  {
    key: "plan",
    target: { tab: "drawing", view: "floor" },
    tabs: ["drawing", "rooms"],
    title: "Planritningen",
    body: "Rita upp bostaden med riktiga mått, eller lägg in planritningen från mäklaren eller arkitekten. Väggvyn visar var skåp, kakel och uttag sitter.",
    tryIt: "Dra i en vägg och se golv och väggar räknas om, eller byt till Vägg och 3D.",
  },
  {
    key: "budget",
    target: { tab: "budget" },
    tabs: ["budget"],
    title: "Budgeten, rum för rum",
    body: "Rummen ger mängderna: golv och väggar i m², lister i meter. Priserna sätter firman själv per arbete, så de ändras inte när du drar i en vägg. Offerten får ROT-avdraget enligt Skatteverkets regler.",
    tryIt: "Öppna ett rum och se arbetena i det.",
  },
  {
    key: "purchases",
    target: { tab: "purchases" },
    tabs: ["purchases"],
    title: "Inköpen",
    body: "Fotografera kvittot eller fakturan. Raderna hamnar på rätt arbete, och du ser vad som är beställt, levererat och betalt.",
    tryIt: "Öppna en order och se vilket arbete raderna hör till.",
  },
  {
    key: "customer",
    target: { tab: "customer" },
    tabs: ["customer"],
    title: "Kundvyn",
    body: "Kunden ser vad som är gjort och vad som är på gång, utan att ringa. Kostnad och marginal syns aldrig för kunden.",
    tryIt: "Rulla i vyn. Det här är allt kunden ser.",
  },
];

export const stepForTab = (tab: string): TourStep["key"] | null => TOUR_STEPS.find((s) => s.tabs.includes(tab as StageTab))?.key ?? null;
