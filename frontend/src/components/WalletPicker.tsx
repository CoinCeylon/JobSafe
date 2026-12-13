import { useEffect, useRef, useState } from "react";
import { toActionError } from "../lib/chainAction";
import { useLang, type Key } from "../lib/i18n";
import { installedWallets, useWallet } from "../lib/wallet";

export function WalletPicker({ onClose }: { onClose: () => void }) {
  const { t } = useLang();
  const { connect } = useWallet();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const wallets = installedWallets();
  useEffect(() => void dialog.current?.showModal(), []);

  const pick = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await connect(id);
      onClose();
    } catch (e) {
      setError(toActionError(e).code);
    }
    setBusy(false);
  };

  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(92vw,24rem)] rounded-2xl p-5 text-ink shadow-xl backdrop:bg-slate-900/50">
      <h2 className="text-lg font-bold">{t("wallet.choose")}</h2>
      <div className="mt-3 space-y-2">
        {wallets.map((w) => (
          <button key={w.id} disabled={busy} onClick={() => pick(w.id)} className="btn btn-quiet w-full justify-start capitalize">
            {w.name}
          </button>
        ))}
        {!wallets.length && (
          <>
            <p>{t("wallet.none")}</p>
            <a className="btn btn-primary w-full" href="https://www.lace.io" target="_blank" rel="noreferrer">
              {t("wallet.get")}
            </a>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {t(`error.${error}` as Key)}
          </p>
        )}
      </div>
      <button onClick={() => dialog.current?.close()} className="btn mt-3 w-full text-muted hover:bg-slate-100">
        {t("action.cancel")}
      </button>
    </dialog>
  );
}
