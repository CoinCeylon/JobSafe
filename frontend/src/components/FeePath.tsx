// Pictures of one payment: the flight (computer), the steps (phone), the money split, and the days left.
import { Lock, Plane, PlaneTakeoff, Scale, Stamp, Undo2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Escrow } from "../lib/api";
import { ada, date, dateTime } from "../lib/format";
import { useLang } from "../lib/i18n";
import { Rosette } from "./ui";

const ACTION = { Funded: "fund", VisaIssued: "visa", Departed: "departure", Refunded: "refund", Resolved: "resolve" } as const;
type Step = keyof typeof ACTION;
const ICON: Record<Step, LucideIcon> = { Funded: Lock, VisaIssued: Stamp, Departed: PlaneTakeoff, Refunded: Undo2, Resolved: Scale };
const whenOf = (e: Escrow, s: Step) => e.tx_hashes.find((x) => x.action === ACTION[s])?.at;

/** Funded → Visa → Departed, or the path ends early at Refunded / Resolved. */
export function StepTimeline({ escrow }: { escrow: Escrow }) {
  const { t, lang } = useLang();
  const early = escrow.stage === "Refunded" || escrow.stage === "Resolved" ? escrow.stage : null;
  const steps: Step[] = early ? ["Funded", ...(whenOf(escrow, "VisaIssued") ? (["VisaIssued"] as const) : []), early] : ["Funded", "VisaIssued", "Departed"];
  return (
    <ol>
      {steps.map((s, i) => {
        const at = whenOf(escrow, s);
        const Icon = ICON[s];
        const next = steps[i + 1];
        return (
          <li key={s} aria-current={escrow.stage === s ? "step" : undefined} className="flex gap-3.5">
            <span className="flex flex-col items-center gap-1">
              <span className={`grid size-9.5 shrink-0 place-items-center rounded-full border-2 ${at ? "border-pine bg-pine text-white" : "border-edge bg-white text-muted"}`}>
                <Icon aria-hidden size={18} />
              </span>
              {next && <span aria-hidden className={`min-h-4 w-0.5 flex-1 ${whenOf(escrow, next) ? "bg-pine" : "bg-line"}`} />}
            </span>
            <span className="pt-1 pb-4">
              <span className={`block leading-snug ${at ? "font-bold" : "font-medium text-muted"}`}>{t(`stage.${s}`)}</span>
              <span className="text-sm text-muted">{at ? dateTime(Date.parse(at), lang) : t("timeline.waiting")}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const ARC = "M20 92 C 170 -14, 430 -14, 580 92";

/** The same three steps as a flight. Only for payments that are still on their way, or have arrived. */
export function FlightPath({ escrow, place }: { escrow: Escrow; place?: string }) {
  const { t, lang } = useLang();
  const at = (s: Step) => {
    const v = whenOf(escrow, s);
    return v ? dateTime(Date.parse(v), lang) : t("timeline.waiting");
  };
  const reached = escrow.stage === "Departed" ? 3 : escrow.stage === "VisaIssued" ? 2 : 1;
  const to = [0, 0.14, 0.57, 0.95][reached]!;
  const stop = (n: number, x: number, y: number, s: Step, anchor: "start" | "middle" | "end", label: string, dy = 30) => (
    <g key={s}>
      <circle cx={x} cy={y} r="7" strokeWidth="3" className={reached >= n ? "fill-pine stroke-pine" : "fill-white stroke-edge"} />
      <text x={x} y={y + dy} textAnchor={anchor} fontSize="16" fontWeight="700" className={reached >= n ? "fill-ink" : "fill-muted"}>
        {label}
      </text>
      <text x={x} y={y + dy + 20} textAnchor={anchor} fontSize="14" className="fill-muted">
        {at(s)}
      </text>
    </g>
  );
  return (
    <svg role="img" aria-label={`${t(`stage.${escrow.stage as Step}`)}. ${place ?? ""}`} viewBox="0 -8 600 160" className="block h-auto w-full" style={{ "--to": to } as React.CSSProperties}>
      <path d={ARC} fill="none" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" className="stroke-[#c3cdc6]" />
      <path d={ARC} pathLength="1" fill="none" strokeWidth="3.5" className="flown stroke-pine" />
      {stop(1, 20, 92, "Funded", "start", t("stage.Funded"))}
      {stop(2, 300, 12.5, "VisaIssued", "middle", t("stage.VisaIssued"), 34)}
      {stop(3, 580, 92, "Departed", "end", place ?? t("stage.Departed"))}
      <g className="plane">
        <Plane aria-hidden x={-17} y={-17} width={34} height={34} strokeWidth={1.6} className="fill-ochre text-pine" />
      </g>
    </svg>
  );
}

/** Where the money is right now. */
export function MoneySplit({ escrow }: { escrow: Escrow }) {
  const { t } = useLang();
  const fee = Number(escrow.fee);
  const paid = whenOf(escrow, "VisaIssued") ? Math.floor((fee * escrow.visa_share_bps) / 10_000) : 0;
  const percent = (paid / fee) * 100;
  return (
    <div>
      <div className="mb-2 flex flex-wrap justify-between gap-x-4">
        <span className="text-muted">
          <b className="text-xl text-ink">{ada(paid)} ADA</b> {t("money.agency")}
        </span>
        <span className="text-right text-muted">
          <b className="text-xl text-ink">{ada(fee - paid)} ADA</b> {t("money.you")}
        </span>
      </div>
      <div aria-hidden className="flex h-5 gap-[3px] overflow-hidden rounded-[5px]">
        {paid > 0 && <span className="bar-in bg-ochre" style={{ width: `${percent}%` }} />}
        <span className="flex-1 bg-[repeating-linear-gradient(115deg,var(--color-pine)_0_9px,#17513f_9px_18px)]" />
      </div>
    </div>
  );
}

/** Days until the worker may take back what is still locked, with the button for it. */
export function Countdown({ deadline, children }: { deadline: number; children: ReactNode }) {
  const { t, lang } = useLang();
  const left = deadline - Date.now();
  const days = Math.max(0, Math.ceil((left - 3_600_000) / 86_400_000));
  return (
    <section className="relative overflow-hidden rounded-[10px] bg-pine p-5 text-white">
      <Rosette size={300} className="-right-28 -bottom-32 text-[#7fb39b]/20" />
      <div className="relative flex items-center gap-4">
        <svg aria-hidden width="92" height="92" viewBox="0 0 100 100" className="shrink-0">
          <circle cx="50" cy="50" r="43" fill="none" strokeWidth="8" className="stroke-white/15" />
          {days > 0 && <circle cx="50" cy="50" r="43" pathLength="1" fill="none" strokeWidth="8" strokeLinecap="round" transform="rotate(-90 50 50)" className="ring stroke-ochre" style={{ strokeDashoffset: 1 - Math.min(1, days / 14) }} />}
          <text x="50" y="62" textAnchor="middle" fontSize="36" fontWeight="800" className="fill-white">
            {days}
          </text>
        </svg>
        <p>
          <span className="block text-lg leading-snug font-bold">{left > 0 ? t("count.until") : t("count.now")}</span>
          <span className="mt-1 block text-[15px] text-mist">{t("count.if", { date: date(deadline, lang) })}</span>
        </p>
      </div>
      <div className="relative mt-4">{children}</div>
    </section>
  );
}
