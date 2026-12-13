import { CircleCheck, ExternalLink, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { explorerTx } from "../lib/api";
import { useLang } from "../lib/i18n";
import { closeToast, readToast, watchToast } from "../lib/toast";

/** Stays on screen when the finished button itself has gone (its row moved on to the next step). */
export function TxToast() {
  const { t } = useLang();
  const hash = useSyncExternalStore(watchToast, readToast);
  if (!hash) return null;
  return (
    <div role="status" className="no-print fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-md animate-up items-center gap-3 rounded-[10px] bg-leaf py-3 pr-3 pl-5 text-white shadow-[0_16px_44px_rgb(8_32_24/0.35)]">
      <CircleCheck aria-hidden size={24} className="draw shrink-0" />
      <span className="font-semibold">{t("action.done")}</span>
      <a className="ml-auto inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4" href={explorerTx(hash)} target="_blank" rel="noreferrer">
        {t("action.receipt")}
        <ExternalLink aria-hidden size={15} />
      </a>
      <button onClick={closeToast} aria-label={t("action.close")} className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-white/10">
        <X aria-hidden size={20} />
      </button>
    </div>
  );
}
