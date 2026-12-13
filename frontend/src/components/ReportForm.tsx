import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { api, get, type Config, type Escrow } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";
import { secretFor } from "../lib/secrets";
import { Spinner } from "./ui";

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
    <section className="space-y-3 rounded-2xl bg-slate-50 p-4">
      <h3 className="text-lg font-bold">{t("report.title")}</h3>
      <p className="text-slate-700">{t("report.promise")}</p>
      {blocked ? (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-950">{t(blocked)}</p>
      ) : state.step === "done" ? (
        <p role="status" className="rounded-xl bg-green-50 p-3 font-semibold text-green-900">
          ✅ {t("report.done", { count: state.count })}
        </p>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <label className="block">
            <span className="font-semibold">{t("report.category")}</span>
            <select name="category" className="field mt-1">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`report.category.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-semibold">{t("report.body")}</span>
            <textarea name="body" required minLength={10} maxLength={2000} rows={4} className="field mt-1" aria-describedby="report-hint" />
          </label>
          <p id="report-hint" className="text-sm text-slate-600">
            {t("report.body_hint")}
          </p>
          <button className="btn btn-primary w-full" disabled={state.step === "working"}>
            {state.step === "working" && <Spinner />}
            {state.step === "error" ? t("action.retry") : t("report.send")}
          </button>
          <p className="text-sm text-slate-600">{state.step === "working" ? t("report.working") : t("report.once")}</p>
          {state.step === "error" && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">
              {t(state.key)}
              {state.detail && <span className="mt-1 block wrap-anywhere">{state.detail}</span>}
            </div>
          )}
        </form>
      )}
    </section>
  );
}
