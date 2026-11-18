/**
 * The two things a worker says, always under the thumb (beslut 18 nov § 2, 9): Fråga, where someone owes
 * him an answer, and Rapportera, the state of the day. Nothing to choose before speaking.
 */
import { useTranslation } from "react-i18next";
import { Camera, MessageSquare } from "lucide-react";
import { useWorkerSend } from "./workerSendStore";

export function WorkerBottomBar({ newCount }: { newCount: number }) {
  const { t } = useTranslation();
  const { openAsk, openReport } = useWorkerSend();
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--rf-hairline)] bg-[var(--rf-surface)] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3" data-testid="worker-bottom-bar">
      <div className="mx-auto flex max-w-lg gap-2.5">
        <button
          type="button"
          onClick={() => openAsk()}
          className="relative flex h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border bg-background text-base font-medium"
          data-testid="worker-open-ask"
        >
          <MessageSquare className="h-[18px] w-[18px]" />
          {t("worker.send.askTitle", "Fråga")}
          {newCount > 0 && (
            <span className="absolute right-3 top-2.5 h-2.5 w-2.5 rounded-full bg-primary" aria-label={t("field.newCount", { count: newCount })} />
          )}
        </button>
        <button
          type="button"
          onClick={openReport}
          className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-base font-medium text-primary-foreground"
          data-testid="worker-open-report"
        >
          <Camera className="h-[18px] w-[18px]" />
          {t("worker.send.report", "Rapportera")}
        </button>
      </div>
    </div>
  );
}
