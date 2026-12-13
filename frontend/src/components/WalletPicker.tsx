import { ChevronRight, ExternalLink, Wallet as WalletIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toActionError } from "../lib/chainAction";
import { useLang, type Key } from "../lib/i18n";
import { installedWallets, useWallet, type Wallet } from "../lib/wallet";
import { Alert, Spinner } from "./ui";

/** The wallets in this browser. `then` runs with the chosen one connected, for example to sign in. */
export function WalletList({ then, busyText }: { then: (w: Wallet) => unknown; busyText?: string }) {
  const { t } = useLang();
  const { connect } = useWallet();
  const [error, setError] = useState<{ code: string; detail?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Wallets add themselves to the page a moment after it loads.
  const [wallets, setWallets] = useState(installedWallets);
  useEffect(() => {
    const timer = setInterval(() => setWallets(installedWallets()), 700);
    return () => clearInterval(timer);
  }, []);

  const pick = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await then(await connect(id));
    } catch (e) {
      setError(toActionError(e));
    }
    setBusy(null);
  };

  return (
    <div className="space-y-2.5">
      {wallets.map((w) => (
        <button key={w.id} disabled={!!busy} onClick={() => pick(w.id)} className="btn btn-quiet min-h-14 w-full !justify-start">
          {busy === w.id ? <Spinner /> : <WalletIcon aria-hidden size={20} className="shrink-0 text-pine" />}
          <span className={busy === w.id ? "" : "capitalize"}>{busy === w.id ? (busyText ?? t("action.wallet")) : w.name}</span>
          <ChevronRight aria-hidden size={18} className="ml-auto shrink-0 text-muted" />
        </button>
      ))}
      {!wallets.length && (
        <>
          <p>{t("wallet.none")}</p>
          <a className="btn btn-primary w-full" href="https://www.lace.io" target="_blank" rel="noreferrer">
            {t("wallet.get")}
            <ExternalLink aria-hidden size={17} />
          </a>
        </>
      )}
      {error && (
        <Alert kind="bad" className="text-sm">
          {error.code === "failed" && error.detail ? error.detail : t(`error.${error.code}` as Key)}
        </Alert>
      )}
    </div>
  );
}

export function WalletPicker({ onClose }: { onClose: () => void }) {
  const { t } = useLang();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => void dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(92vw,25rem)] rounded-xl p-6 text-ink shadow-[0_26px_64px_rgb(4_20_14/0.42)]">
      <h2 className="mb-4 text-xl font-bold tracking-tight">{t("wallet.choose")}</h2>
      <WalletList then={onClose} />
      <button onClick={() => dialog.current?.close()} className="mt-2 min-h-11 w-full cursor-pointer font-semibold text-muted hover:text-ink">
        {t("action.cancel")}
      </button>
    </dialog>
  );
}
