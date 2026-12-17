import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, FolderOpen } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMyProjects } from "@/hooks/useMyProjects";
import { isDemoProject } from "@/services/demoProjectService";

interface ProjectSwitcherProps {
  projectId: string;
  projectName: string;
  /** Guests and public-demo visitors have no project list: show the name only. */
  enabled: boolean;
  className?: string;
}

/** The project's name in the header; a click lists the user's projects to switch to. */
export function ProjectSwitcher({ projectId, projectName, enabled, className }: ProjectSwitcherProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { projects } = useMyProjects(enabled);
  const others = projects.filter((p) => p.id !== projectId);

  if (!enabled || others.length === 0) {
    return (
      <span className={`text-sm font-medium text-foreground max-w-[180px] ${className ?? ""}`} title={projectName}>
        <span className="truncate">{projectName}</span>
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="project-switcher"
          title={t("nav.switchProject", "Byt projekt")}
          className={`items-center gap-1 rounded-md px-1.5 py-1 text-sm font-medium text-foreground hover:bg-accent/60 transition-colors max-w-[200px] ${className ?? ""}`}
        >
          <span className="truncate">{projectName}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 max-h-[70dvh] overflow-y-auto bg-popover z-[100]">
        <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
          {t("nav.myProjects")}
        </DropdownMenuLabel>
        {projects.map((proj) => {
          const current = proj.id === projectId;
          return (
            <DropdownMenuItem
              key={proj.id}
              onClick={() => { if (!current) navigate(`/projects/${proj.id}`); }}
              className={`cursor-pointer ${current ? "bg-accent/60 font-medium" : ""}`}
            >
              {current ? <Check className="mr-2 h-4 w-4" /> : <FolderOpen className="mr-2 h-4 w-4" />}
              <span className="truncate">{proj.name}</span>
              {isDemoProject(proj.project_type) && (
                <span className="ml-2 shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary">
                  {t("demoProject.badge", "Demo")}
                </span>
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
