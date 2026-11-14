import { useTranslation } from "react-i18next";
import { Eye, Lock } from "lucide-react";
import { taskReadersOf } from "./taskReaders";
import { joinNames, useTaskReaders } from "./useTaskReaders";
import { useIsProfessional } from "@/hooks/useIsProfessional";

interface Props {
  projectId: string;
  taskId: string;
  /** "Bara firman" is on for the line being written. */
  internal: boolean;
}

/**
 * One line under the job card's composer: who reads what you are about to write
 * (beslut-fable-2026-11-08-hantverkaren-hor § 3). The blind review 6 nov wrote to Jonas without knowing
 * whether he would get it; nothing on the card said who reads.
 */
export function TaskReadersLine({ projectId, taskId, internal }: Props) {
  const { t, i18n } = useTranslation();

  const { data: readers } = useTaskReaders(projectId);
  // A homeowner running her own renovation is not "the firm" (ux-rond 13 nov: "bara firman läser" in Sofia's own job).
  const { isProfessional, loading } = useIsProfessional();
  const own = !loading && !isProfessional;

  if (!readers) return null;

  if (internal) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-foreground/75" data-testid="task-readers">
        <Lock className="h-3 w-3 shrink-0" />
        {own ? t("comments.readers.onlyYou", "Only you read this one.") : t("comments.readers.onlyFirm", "Only the firm reads this one.")}
      </p>
    );
  }

  const { workers, shared, hasClient } = taskReadersOf(taskId, readers.links, readers.shares);
  // "via sin länk": a worker link is not an account, so he is not under Tilldela (blind review 8 nov).
  const names = [...workers.map((name) => t("comments.readers.viaLink", "{{name}} (via link)", { name })), ...shared, ...(hasClient ? [t("comments.readers.client", "the client")] : [])];
  const list = joinNames(names, i18n.language);

  return (
    <p className="flex items-center gap-1.5 text-xs text-foreground/75" data-testid="task-readers">
      <Eye className="h-3 w-3 shrink-0" />
      {names.length > 0
        ? t("comments.readers.readBy", "Read by {{list}}", { list })
        : own
          ? t("comments.readers.nobodyOwn", "No tradesperson on this job yet: only you read.")
          : t("comments.readers.nobody", "No worker or client on this job yet: only the firm reads.")}
    </p>
  );
}
