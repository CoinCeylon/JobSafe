import { ExternalLink, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { explorerTx } from "../lib/api";
import { useChainAction, type ActionState, type ChainRequest } from "../lib/chainAction";
import { useLang, type Key } from "../lib/i18n";
import { Alert, Spinner } from "./ui";

const Receipt = ({ hash }: { hash: string }) => {
  const { t } = useLang();
  return (
    <a className="link inline-flex items-center gap-1 whitespace-nowrap" href={explorerTx(hash)} target="_blank" rel="noreferrer">
      {t("action.receipt")}
      <ExternalLink aria-hidden size={14} />
    </a>
  );
};

export function ActionStatus({ state }: { state: ActionState }) {
  const { t } = useLang();
  if (state.step === "pending")
    return (
      <div role="status" className="min-w-48 text-left">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold">
          <span aria-hidden className="size-2.5 shrink-0 animate-pulse-soft rounded-full bg-ochre" />
          {t("action.pending")}
        </p>
        <div aria-hidden className="waitbar my-2" />
        <p className="text-sm">
          <Receipt hash={state.txHash} />
        </p>
      </div>
    );
  if (state.step === "done")
    return (
      <Alert kind="good" className="text-sm font-semibold">
        {t("action.done")}. <Receipt hash={state.txHash} />
      </Alert>
    );
  if (state.step === "error")
    return (
      <Alert kind="bad" className="text-sm">
        {t(`error.${state.code}` as Key)} {state.code === "slow" && state.detail && <Receipt hash={state.detail} />}
        {state.code === "failed" && state.detail && <span className="mt-1 block">{state.detail}</span>}
      </Alert>
    );
  return null;
}

/** One chain action with its four states: ready → confirm in wallet → sent → done (or a clear error). */
export function ActionButton(props: {
  label: ReactNode;
  icon?: LucideIcon;
  make: () => ChainRequest | Promise<ChainRequest>;
  kind?: "primary" | "quiet" | "danger" | "ochre" | "ghost";
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useLang();
  const { state, run } = useChainAction();
  const Icon = state.step === "error" ? RotateCcw : props.icon;
  return (
    <div className={`space-y-2 ${props.className ?? ""}`}>
      {/* After "done" the button goes away: pressing it again would send a second transaction. */}
      {state.step !== "done" && state.step !== "pending" && !(state.step === "error" && state.code === "slow") && (
        <button className={`btn btn-${props.kind ?? "primary"} w-full`} disabled={state.step === "wallet" || props.disabled} onClick={() => run(props.make)}>
          {state.step === "wallet" ? <Spinner /> : Icon && <Icon aria-hidden size={18} className="shrink-0" />}
          {state.step === "wallet" ? t("action.wallet") : state.step === "error" ? t("action.retry") : props.label}
        </button>
      )}
      <ActionStatus state={state} />
    </div>
  );
}
