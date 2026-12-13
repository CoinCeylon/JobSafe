import type { Escrow } from "../lib/api";
import { dateTime } from "../lib/format";
import { useLang } from "../lib/i18n";

const ACTION = { Funded: "fund", VisaIssued: "visa", Departed: "departure", Refunded: "refund", Resolved: "resolve" } as const;
type Step = keyof typeof ACTION;

/** Funded → Visa → Departed, or the path ends early at Refunded / Resolved. */
export function StepTimeline({ escrow }: { escrow: Escrow }) {
  const { t, lang } = useLang();
  const when = (stage: Step) => escrow.tx_hashes.find((x) => x.action === ACTION[stage])?.at;
  const early = escrow.stage === "Refunded" || escrow.stage === "Resolved" ? escrow.stage : null;
  const steps: Step[] = early ? ["Funded", ...(when("VisaIssued") ? (["VisaIssued"] as const) : []), early] : ["Funded", "VisaIssued", "Departed"];
  return (
    <ol>
      {steps.map((s, i) => {
        const at = when(s);
        const current = escrow.stage === s;
        const next = steps[i + 1];
        return (
          <li key={s} aria-current={current ? "step" : undefined} className="relative flex gap-3 pb-4 last:pb-0">
            {next && <span aria-hidden className={`absolute top-6 bottom-0 left-[11px] w-0.5 ${when(next) ? "bg-brand" : "bg-slate-200"}`} />}
            <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${at ? "bg-brand text-white" : "border-2 border-slate-300 bg-white"}`}>
              {at && "✓"}
            </span>
            <span className="flex flex-1 flex-wrap justify-between gap-x-3">
              <span className={current ? "font-bold" : at ? "" : "text-muted"}>{t(`stage.${s}`)}</span>
              <span className="text-sm text-muted">{at ? dateTime(Date.parse(at), lang) : t("timeline.waiting")}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
