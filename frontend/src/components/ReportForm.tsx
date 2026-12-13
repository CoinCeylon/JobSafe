import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, Send } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { api, get, type Config, type Escrow } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";
import { secretFor } from "../lib/secrets";
import { Alert, Rosette, Spinner } from "./ui";

const CATEGORIES = ["overcharging", "fake_job", "contract_changed", "abuse", "no_refund", "other"] as const;
type State = { step: "idle" | "working" } | { step: "done"; count: number } | { step: "error"; key: Key; detail?: string };

export default function ReportForm({ escrow, licenceNo }: { escrow: Escrow; licenceNo: string }) {
  const { t } = useLang();
  const queries = useQueryClient();
  const { data: config } = useQuery({ queryKey: ["config"], queryFn: () => get<Config>("/config") });
  const [state, setState] = useState<State>({ step: "idle" });
  // The proof can be used once. If only saving the text fails, "try again" must not file a second proof.
  const filed = useRef<string | null>(null);

  const blocked: Key | null = !config?.midnight_contract
    ? "report.unavailable"
    : !secretFor(escrow.id)
      ? "report.no_secret"
      : !escrow.midnight_tx
        ? "report.not_enabled"
        : null;

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState({ step: "working" });
    try {
      if (!filed.current) {
        const { fileComplaint } = await import("../lib/midnight");
        filed.current = await fileComplaint({ contractAddress: config!.midnight_contract!, escrowId: escrow.id, licenceNo });
      }
      const { complaints } = await api<{ complaints: number }>("POST", "/complaints", {
        licence_no: licenceNo,
        category: form.get("category"),
        body: String(form.get("body")).trim(),
        midnight_tx: filed.current,
      });
      setState({ step: "done", count: complaints });
      void queries.invalidateQueries({ queryKey: ["verify"] });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const known = code && ["need_wallet", "wallet_locked", "no_dust", "no_secret", "already", "not_enabled"].includes(code);
      setState(known ? { step: "error", key: `report.${code}` as Key } : { step: "error", key: "error.failed", detail: String((err as Error)?.message ?? err).slice(0, 300) });
    }
  };

  return (
    <section className="mb-3 animate-up overflow-hidden rounded-[10px] border border-line">
      <header className="relative overflow-hidden bg-pine p-5 text-white">
        <Rosette size={300} className="-top-20 -right-28 text-[#7fb39b]/22" />
        <div className="relative max-w-2xl">
          <EyeOff aria-hidden size={30} strokeWidth={1.7} className="text-ochre" />
          <h3 className="mt-2.5 text-2xl leading-tight font-bold tracking-tight">{t("report.title")}</h3>
          <p className="mt-1.5 text-mist">{t("report.promise")}</p>
        </div>
      </header>
      <div className="bg-fog p-5">
        {blocked ? (
          <Alert kind="warn">{t(blocked)}</Alert>
        ) : state.step === "done" ? (
          <Alert kind="good" className="font-semibold">
            {t("report.done", { count: state.count })}
          </Alert>
        ) : (
          <form onSubmit={send} className="max-w-2xl space-y-4">
            <label className="block">
              <span className="font-semibold">{t("report.category")}</span>
              <select name="category" className="field mt-1.5">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`report.category.${c}`)}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <label className="block">
                <span className="font-semibold">{t("report.body")}</span>
                <textarea name="body" required minLength={10} maxLength={2000} rows={4} className="field mt-1.5" aria-describedby="report-hint" />
              </label>
              <p id="report-hint" className="mt-1.5 text-sm text-muted">
                {t("report.body_hint")}
              </p>
            </div>
            <button className="btn btn-primary min-h-13 w-full" disabled={state.step === "working"}>
              {state.step === "working" ? <Spinner /> : <Send aria-hidden size={18} />}
              {state.step === "error" ? t("action.retry") : t("report.send")}
            </button>
            <p className="text-[15px] text-muted">{state.step === "working" ? t("report.working") : t("report.once")}</p>
            {state.step === "error" && (
              <Alert kind="bad" className="text-sm">
                {t(state.key)}
                {state.detail && <span className="mt-1 block">{state.detail}</span>}
              </Alert>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
