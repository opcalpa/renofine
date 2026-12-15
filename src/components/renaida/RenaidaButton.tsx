import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useRenaidaStore } from "@/stores/renaidaStore";
import { RenaidaMark } from "./RenaidaMark";

/** Renaida in the project's header: her one door there, so her bubble never lies over a page's own buttons. */
export function RenaidaButton() {
  const { t } = useTranslation();
  const open = useRenaidaStore((s) => s.panelOpen);
  useEffect(() => {
    useRenaidaStore.getState().setHeaderButton(true);
    return () => useRenaidaStore.getState().setHeaderButton(false);
  }, []);
  return (
    <button
      type="button"
      data-renaida-opener
      aria-expanded={open}
      onClick={() => useRenaidaStore.getState().setPanelOpen(!open)}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card pl-1.5 pr-3 text-[13px] hover:bg-accent/60 md:h-9"
    >
      <RenaidaMark size={24} />
      {t("helpBot.title", "Renaida")}
    </button>
  );
}
