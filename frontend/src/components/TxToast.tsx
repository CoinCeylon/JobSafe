import { useSyncExternalStore } from "react";
import { explorerTx } from "../lib/api";
import { closeToast, readToast, watchToast } from "../lib/toast";
import { useLang } from "../lib/i18n";

/** Stays on screen when the finished button itself has gone (its row moved on to the next step). */
export function TxToast() {
  const { t } = useLang();
  const hash = useSyncExternalStore(watchToast, readToast);
  if (!hash) return null;
  return (
    <div role="status" className="no-print fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-green-800 p-4 text-white shadow-xl">
      <span className="font-semibold">✅ {t("action.done")}</span>
      <a className="underline underline-offset-2" href={explorerTx(hash)} target="_blank" rel="noreferrer">
        {t("action.receipt")} ↗
      </a>
      <button onClick={closeToast} aria-label={t("action.close")} className="grid size-11 cursor-pointer place-items-center rounded-xl text-xl hover:bg-white/10">
        ×
      </button>
    </div>
  );
}
