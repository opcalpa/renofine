import { useTranslation } from "react-i18next";
import { taskReadersOf } from "./taskReaders";
import { useTaskReaders } from "./useTaskReaders";

interface Props {
  projectId: string;
  taskId: string;
  /** The account under Tilldela, if any. A worker link is not an account and never stands there. */
  assigneeName?: string | null;
}

/**
 * "På jobbet: Marek · Jonas (via länken) · kunden ser arbetet", under the job card's title
 * (beslut-fable-2026-11-08-arbetskortet § 2). Both blind reviews stopped at "Tilldela: Unassigned" while
 * the composer said "Läses av Jonas"; this line answers who is on the job. Nobody on it: no line.
 */
export function OnTheJobLine({ projectId, taskId, assigneeName }: Props) {
  const { t } = useTranslation();
  const { data: readers } = useTaskReaders(projectId);
  if (!readers) return null;

  const { workers, hasClient } = taskReadersOf(taskId, readers.links, readers.shares);
  const people = [
    ...(assigneeName ? [assigneeName] : []),
    ...workers.filter((w) => w !== assigneeName).map((name) => t("comments.readers.viaLink", "{{name}} (via link)", { name })),
  ];
  const parts = [...people, ...(hasClient ? [t("comments.onTheJob.clientSees", "the client sees the job")] : [])];
  if (parts.length === 0) return null;

  return (
    <p className="truncate text-xs text-foreground/75" data-testid="on-the-job">
      {t("comments.onTheJob.label", "On the job:")} {parts.join(" · ")}
    </p>
  );
}
