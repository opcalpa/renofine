import { useTranslation } from "react-i18next";
import { CheckSquare, FolderOpen, Home, Map as MapIcon, MessageSquare, MoreHorizontal, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ProjectNavGroup, ProjectNavIcon, ProjectNavPage } from "./projectNav";

const ICONS: Record<ProjectNavIcon, React.ElementType> = {
  home: Home,
  work: CheckSquare,
  drawing: MapIcon,
  economy: Wallet,
  messages: MessageSquare,
  files: FolderOpen,
  more: MoreHorizontal,
};

interface MobileBottomNavProps {
  groups: ProjectNavGroup[];
  activeGroupId: string | null;
  activePageId: string | null;
  onOpen: (page: ProjectNavPage) => void;
}

/** The project's menu on a phone: at most five choices, all in sight, the same as the computer's (projectNav). */
export function MobileBottomNav({ groups, activeGroupId, activePageId, onOpen }: MobileBottomNavProps) {
  const { t } = useTranslation();

  const inner = (group: ProjectNavGroup) => {
    const Icon = ICONS[group.icon];
    return (
      <>
        <Icon className="h-5 w-5" />
        <span className="max-w-full truncate text-[11px] font-medium">{t(group.labelKey)}</span>
      </>
    );
  };
  const shell = (on: boolean) =>
    cn("flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 transition-colors", on ? "text-primary" : "text-muted-foreground");

  return (
    <nav
      aria-label={t("nav.projectMenu", "Projektets meny")}
      className="fixed bottom-0 left-0 right-0 z-50 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      data-testid="project-menu-phone"
    >
      {groups.map((group) => {
        const on = group.id === activeGroupId;
        if (group.main) {
          return (
            <button key={group.id} type="button" aria-current={on ? "page" : undefined} className={shell(on)} onClick={() => onOpen(group.main!)}>
              {inner(group)}
            </button>
          );
        }
        return (
          <DropdownMenu key={group.id}>
            <DropdownMenuTrigger asChild>
              <button type="button" className={shell(on)} data-testid="project-menu-more-phone">
                {inner(group)}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={8} collisionPadding={8} className="w-64">
              {group.pages.map((page) => (
                <DropdownMenuItem
                  key={page.id}
                  onSelect={() => onOpen(page)}
                  className={cn("h-12 cursor-pointer px-3 text-base", page.id === activePageId && "bg-accent font-medium")}
                >
                  {t(page.labelKey)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}
