import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ProjectNavGroup, ProjectNavPage } from "./projectNav";

interface Props {
  groups: ProjectNavGroup[];
  activeGroupId: string | null;
  activePageId: string | null;
  onOpen: (page: ProjectNavPage) => void;
}

const item = "h-9 shrink-0 rounded-md px-2.5 text-[13px] tracking-[-0.002em] transition-colors lg:px-3.5 lg:text-sm";
const tone = (on: boolean) => (on ? "bg-accent/60 font-medium text-foreground" : "text-muted-foreground hover:text-foreground");

/** The project's menu on a computer: the same choices as the phone's row, from projectNav. */
export function ProjectMenu({ groups, activeGroupId, activePageId, onOpen }: Props) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("nav.projectMenu", "Projektets meny")} className="hidden min-w-0 flex-1 items-center gap-0.5 md:flex lg:gap-1" data-testid="project-menu">
      {groups.map((group) =>
        group.main ? (
          <button
            key={group.id}
            type="button"
            aria-current={group.id === activeGroupId ? "page" : undefined}
            className={cn(item, tone(group.id === activeGroupId))}
            onClick={() => onOpen(group.main!)}
          >
            {t(group.labelKey)}
          </button>
        ) : (
          <DropdownMenu key={group.id}>
            <DropdownMenuTrigger asChild>
              <button type="button" className={cn(item, "inline-flex items-center gap-1", tone(group.id === activeGroupId))} data-testid="project-menu-more">
                {t(group.labelKey)}
                <ChevronDown className="h-3 w-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[200px]">
              {group.pages.map((page) => (
                <DropdownMenuItem
                  key={page.id}
                  onSelect={() => onOpen(page)}
                  className={cn("cursor-pointer py-2", page.id === activePageId && "bg-accent font-medium")}
                >
                  {t(page.labelKey)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      )}
    </nav>
  );
}

/** The pages inside the choice you are in (Budget · Offerter · Fakturor · Inköp · Tid), at the top of the page. */
export function ProjectSubTabs({ groups, activeGroupId, activePageId, onOpen }: Props) {
  const { t } = useTranslation();
  const group = groups.find((g) => g.id === activeGroupId);
  if (!group?.main || group.pages.length < 2) return null;
  return (
    <div className="container pt-2 md:pt-4">
      <nav aria-label={t(group.labelKey)} className="scrollbar-hide flex gap-1 overflow-x-auto border-b" data-testid="project-sub-tabs">
        {group.pages.map((page) => {
          const on = page.id === activePageId;
          return (
            <button
              key={page.id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => onOpen(page)}
              className={cn(
                "-mb-px h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm transition-colors",
                on ? "border-primary font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t(page.labelKey)}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
