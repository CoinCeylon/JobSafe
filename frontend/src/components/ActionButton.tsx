import { explorerTx } from "../lib/api";
import { useChainAction, type ActionState, type ChainRequest } from "../lib/chainAction";
import { useLang, type Key } from "../lib/i18n";
import { Spinner } from "./ui";

const Receipt = ({ hash }: { hash: string }) => {
  const { t } = useLang();
  return (
    <a className="link whitespace-nowrap" href={explorerTx(hash)} target="_blank" rel="noreferrer">
      {t("action.receipt")} ↗
    </a>
  );
};

export function ActionStatus({ state }: { state: ActionState }) {
  const { t } = useLang();
  if (state.step === "pending")
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner /> <span>{t("action.pending")} <Receipt hash={state.txHash} /></span>
      </p>
    );
  if (state.step === "done")
    return (
      <p role="status" className="text-sm font-semibold text-green-800">
        ✅ {t("action.done")} · <Receipt hash={state.txHash} />
      </p>
    );
  if (state.step === "error")
    return (
      <div role="alert" className="rounded-xl bg-red-50 p-3 text-left text-sm text-red-900">
        {t(`error.${state.code}` as Key)} {state.code === "slow" && state.detail && <Receipt hash={state.detail} />}
        {state.code === "failed" && state.detail && <span className="mt-1 block wrap-anywhere text-red-800">{state.detail}</span>}
      </div>
    );
  return null;
}

/** One chain action with its four states: ready → confirm in wallet → sent → done (or a clear error). */
export function ActionButton(props: {
  label: string;
  make: () => ChainRequest | Promise<ChainRequest>;
  kind?: "primary" | "quiet" | "danger";
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useLang();
  const { state, run } = useChainAction();
  const busy = state.step === "wallet" || state.step === "pending";
  return (
    <div className={`space-y-2 ${props.className ?? ""}`}>
      {/* After "done" the button goes away: pressing it again would send a second transaction. */}
      {state.step !== "done" && state.step !== "pending" && !(state.step === "error" && state.code === "slow") && (
        <button className={`btn btn-${props.kind ?? "primary"} w-full`} disabled={busy || props.disabled} onClick={() => run(props.make)}>
          {state.step === "wallet" ? (
            <>
              <Spinner /> {t("action.wallet")}
            </>
          ) : state.step === "error" ? (
            t("action.retry")
          ) : (
            props.label
          )}
        </button>
      )}
      <ActionStatus state={state} />
    </div>
  );
}
