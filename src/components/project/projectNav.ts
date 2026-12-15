/**
 * The project's menu, declared once (BACKLOG navigation-per-role-and-overview-2026-12-15, canvas "Menyn per roll").
 * The computer's row, the phone's row and the sub-tabs all read this list, so a page can never be in one and
 * missing from the other. At most five choices: the everyday ones, and "Mer" for the rest. A group with one page
 * left carries that page's own name, and "Mer" is not there when everything fits.
 */
export type ProjectNavRole = "firm" | "homeowner" | "customer" | "planningContributor";

export type ProjectNavIcon = "home" | "work" | "drawing" | "economy" | "messages" | "files" | "more";

export interface ProjectNavPage {
  id: string;
  tab: string;
  subTab?: string;
  labelKey: string;
}

export interface ProjectNavGroup {
  id: string;
  icon: ProjectNavIcon;
  labelKey: string;
  pages: ProjectNavPage[];
  /** The page a click on the group opens; "Mer" has none, it opens its list. */
  main: ProjectNavPage | null;
}

const PAGES = {
  overview: { id: "overview", tab: "overview", labelKey: "nav.mobileNav.overview" },
  customerHome: { id: "customerHome", tab: "sharing", labelKey: "nav.mobileNav.customerView" },
  planning: { id: "planning", tab: "planning", labelKey: "nav.mobileNav.planning" },
  tasks: { id: "tasks", tab: "tasks", labelKey: "nav.allTasks" },
  drawing: { id: "drawing", tab: "spaceplanner", subTab: "floorplan", labelKey: "nav.mobileNav.drawing" },
  rooms: { id: "rooms", tab: "spaceplanner", subTab: "rooms", labelKey: "projectDetail.rooms" },
  budget: { id: "budget", tab: "budget", labelKey: "nav.mobileNav.budget" },
  quotes: { id: "quotes", tab: "quotes", labelKey: "quotes.title" },
  invoices: { id: "invoices", tab: "invoices", labelKey: "invoices.title" },
  purchases: { id: "purchases", tab: "purchases", labelKey: "nav.mobileNav.purchases" },
  time: { id: "time", tab: "timetracking", labelKey: "nav.mobileNav.time" },
  messages: { id: "messages", tab: "chat", labelKey: "nav.mobileNav.chat" },
  files: { id: "files", tab: "files", labelKey: "nav.mobileNav.files" },
  team: { id: "team", tab: "team", labelKey: "nav.mobileNav.team" },
  customersView: { id: "customersView", tab: "sharing", labelKey: "nav.customersView" },
  sharing: { id: "sharing", tab: "sharing", labelKey: "nav.mobileNav.sharing" },
  inspections: { id: "inspections", tab: "inspections", labelKey: "inspections.tabLabel" },
} satisfies Record<string, ProjectNavPage>;

const MAX_CHOICES = 5;
const ECONOMY = [PAGES.budget, PAGES.quotes, PAGES.invoices, PAGES.purchases, PAGES.time];

interface GroupDef {
  id: string;
  icon: ProjectNavIcon;
  labelKey: string;
  pages: ProjectNavPage[];
}

const single = (icon: ProjectNavIcon, page: ProjectNavPage): GroupDef => ({ id: page.id, icon, labelKey: page.labelKey, pages: [page] });
const economy: GroupDef = { id: "economy", icon: "economy", labelKey: "nav.economy", pages: ECONOMY };
// The customer looks for what she was sent before what it adds up to.
const customerEconomy: GroupDef = { ...economy, pages: [PAGES.quotes, PAGES.invoices, PAGES.budget] };

function defsFor(role: ProjectNavRole): { direct: GroupDef[]; rest: ProjectNavPage[] } {
  if (role === "planningContributor") return { direct: [single("work", PAGES.planning)], rest: [] };
  if (role === "customer") {
    return {
      direct: [single("home", PAGES.customerHome), single("messages", PAGES.messages), customerEconomy, single("drawing", PAGES.drawing), single("files", PAGES.files)],
      rest: [],
    };
  }
  return {
    direct: [
      single("home", PAGES.overview),
      { id: "work", icon: "work", labelKey: "nav.mobileNav.tasks", pages: [PAGES.planning, PAGES.tasks] },
      single("drawing", PAGES.drawing),
      economy,
    ],
    rest: [PAGES.messages, PAGES.files, PAGES.rooms, PAGES.team, role === "firm" ? PAGES.customersView : PAGES.sharing, PAGES.inspections],
  };
}

export function projectNav(opts: {
  role: ProjectNavRole;
  isPageBlocked: (page: ProjectNavPage) => boolean;
  /** While the project is planned or quoted, Arbeten opens on Planering; after that on the list of tasks. */
  isQuotePhase: boolean;
}): ProjectNavGroup[] {
  const { direct, rest } = defsFor(opts.role);
  const open = (pages: ProjectNavPage[]) => pages.filter((p) => !opts.isPageBlocked(p));

  const groups: ProjectNavGroup[] = [];
  for (const def of direct) {
    const pages = open(def.pages);
    if (pages.length === 0) continue;
    const onlyOne = pages.length === 1 && def.pages.length > 1;
    const preferred = def.id === "work" && !opts.isQuotePhase ? pages.find((p) => p.id === "tasks") : undefined;
    groups.push({
      id: def.id,
      icon: def.icon,
      // "Arbeten" stays "Arbeten" when the list is its only page; any other lone page says its own name.
      labelKey: onlyOne && pages[0].id !== "tasks" ? pages[0].labelKey : def.labelKey,
      pages,
      main: preferred ?? pages[0],
    });
  }

  const restPages = open(rest);
  if (groups.length + restPages.length <= MAX_CHOICES) {
    for (const page of restPages) {
      const icon: ProjectNavIcon = page.id === "messages" ? "messages" : page.id === "files" ? "files" : "more";
      groups.push({ id: page.id, icon, labelKey: page.labelKey, pages: [page], main: page });
    }
  } else {
    groups.push({ id: "more", icon: "more", labelKey: "nav.mobileNav.more", pages: restPages, main: null });
  }
  return groups;
}

const isPage = (page: ProjectNavPage, tab: string, subTab: string | null) => {
  if (page.tab !== tab) return false;
  if (tab !== "spaceplanner") return true;
  return page.subTab === (subTab ?? "rooms");
};

/** Where you are. A page outside the menu (an old link, the customer's task) belongs to the first choice. */
export function activeNav(groups: ProjectNavGroup[], tab: string, subTab: string | null): { group: ProjectNavGroup | null; page: ProjectNavPage | null } {
  for (const group of groups) {
    const page = group.pages.find((p) => isPage(p, tab, subTab));
    if (page) return { group, page };
  }
  const drawing = tab === "spaceplanner" ? groups.find((g) => g.id === "drawing") : undefined;
  return { group: drawing ?? groups[0] ?? null, page: null };
}
