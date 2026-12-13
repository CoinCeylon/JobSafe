import {
  BadgeCheck,
  Ban,
  Check,
  CircleAlert,
  CircleCheck,
  Clock,
  LoaderCircle,
  Lock,
  OctagonX,
  PlaneTakeoff,
  Scale,
  Stamp,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, type ReactNode } from "react";
import type { Verdict } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";

/** Fine security-print lines, as on a permit. Our own drawing, not an official seal. Rings turn slowly against each other. */
export function Rosette({ size, className = "", petals = 30, rings = 6 }: { size: number; className?: string; petals?: number; rings?: number }) {
  const paths = useMemo(
    () =>
      Array.from({ length: rings }, (_, r) => {
        const base = 92 - r * 15;
        const amp = 9 - r * 0.8;
        return [0, Math.PI].map((phase) => {
          const points = Array.from({ length: 121 }, (_, i) => {
            const a = (i * 3 * Math.PI) / 180;
            const radius = base + amp * Math.sin((petals * a) / 2 + phase + r * 0.6);
            return `${(100 + radius * Math.cos(a)).toFixed(1)} ${(100 + radius * Math.sin(a)).toFixed(1)}`;
          });
          return `M${points.join("L")}Z`;
        });
      }),
    [petals, rings],
  );
  return (
    <svg aria-hidden width={size} height={size} viewBox="-4 -4 208 208" fill="none" stroke="currentColor" strokeWidth="0.7" className={`pointer-events-none absolute max-w-none ${className}`}>
      {paths.map((pair, i) => (
        <g key={i} className={i % 2 ? "spin-slow" : "spin-slow back"}>
          {pair.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      ))}
    </svg>
  );
}

const LOOK: Record<Verdict, { Icon: LucideIcon; box: string; sub: string; line: string; motion: string }> = {
  VERIFIED: { Icon: BadgeCheck, box: "bg-leaf text-white", sub: "text-[#d9ebe1]", line: "text-[#8fc4a9]/30", motion: "draw" },
  CAUTION: { Icon: TriangleAlert, box: "bg-ochre text-[#201503]", sub: "text-[#3d2a08]", line: "text-[#8a5a0c]/30", motion: "draw" },
  HIGH_RISK: { Icon: OctagonX, box: "bg-danger text-white", sub: "text-[#f7dcdc]", line: "text-[#e39a9c]/30", motion: "shake" },
};

/** The answer, before anything else on the page. Never colour alone: icon + word + sentence. */
export function VerdictBanner({ verdict, title, text }: { verdict: Verdict; title?: string; text?: string }) {
  const { t } = useLang();
  const { Icon, box, sub, line, motion } = LOOK[verdict];
  return (
    <section role="status" className={`relative overflow-hidden py-6 sm:py-11 ${box}`}>
      <Rosette size={460} petals={28} className={`top-1/2 -right-40 -translate-y-1/2 sm:right-[2%] ${line}`} />
      <div className="wrap relative flex items-start gap-3.5 sm:items-center sm:gap-6">
        <Icon aria-hidden strokeWidth={1.6} className={`size-11 shrink-0 sm:size-17 ${motion}`} />
        <div className="min-w-0">
          <h1 className="text-[1.7rem] leading-[1.12] font-extrabold tracking-tight sm:text-[2.75rem]">{title ?? t(`verdict.${verdict}.title`)}</h1>
          <p className={`mt-2 max-w-2xl sm:text-lg ${sub}`}>{text ?? t(`verdict.${verdict}.text`)}</p>
        </div>
      </div>
    </section>
  );
}

export type Row = { icon?: LucideIcon; label: ReactNode; value: ReactNode; tone?: "good" | "bad" };
const TONE = { good: "text-leaf", bad: "text-danger" };
export const Rows = ({ rows }: { rows: Row[] }) => (
  <dl className="divide-y divide-line">
    {rows.map(({ icon: Icon, label, value, tone }, i) => (
      <div key={i} className="flex flex-wrap items-center justify-between gap-x-5 py-3">
        <dt className="flex items-center gap-2.5 text-muted">
          {Icon && <Icon aria-hidden size={17} strokeWidth={1.75} className="shrink-0" />}
          {label}
        </dt>
        <dd className={`ml-auto text-right font-semibold ${tone ? TONE[tone] : ""}`}>{value}</dd>
      </div>
    ))}
  </dl>
);

type PillLook = [text: string, look: string, Icon: LucideIcon];
const PILL: Record<string, PillLook> = {
  Active: ["Active", "bg-leaf-soft text-leaf", CircleCheck],
  Approved: ["Approved", "bg-leaf-soft text-leaf", CircleCheck],
  Departed: ["Departed", "bg-leaf-soft text-leaf", PlaneTakeoff],
  Suspended: ["Suspended", "bg-danger-soft text-danger", Ban],
  Revoked: ["Revoked", "bg-danger-soft text-danger", Ban],
  Rejected: ["Rejected", "bg-danger-soft text-danger", X],
  Tampered: ["Changed", "bg-danger-soft text-danger", OctagonX],
  Expired: ["Expired", "bg-danger-soft text-danger", Clock],
  Pending: ["Waiting for SLBFE", "bg-ochre-soft text-ochre-ink", Clock],
  Funded: ["Fee locked", "bg-[#e6ebe8] text-pine", Lock],
  VisaIssued: ["Visa issued", "bg-ochre-soft text-ochre-ink", Stamp],
  Refunded: ["Money returned", "bg-[#eceeeb] text-muted", Undo2],
  Resolved: ["Settled by SLBFE", "bg-[#eceeeb] text-muted", Scale],
};
export function StatusPill({ status, text }: { status: string; text?: string }) {
  const [label, look, Icon] = PILL[status] ?? [status, "bg-[#eceeeb] text-muted", Check];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-[5px] py-1 pr-2.5 pl-2 text-[13px] leading-tight font-semibold ${look}`}>
      <Icon aria-hidden size={14} strokeWidth={2} className="shrink-0" />
      {text ?? label}
    </span>
  );
}

export const Spinner = () => <LoaderCircle aria-hidden size={19} className="shrink-0 animate-spin" />;

export const Loading = ({ text }: { text: string }) => (
  <p role="status" className="flex items-center justify-center gap-3 py-16 text-muted">
    <Spinner /> {text}
  </p>
);

export const EmptyState = ({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) => (
  <div className="rounded-[10px] border border-dashed border-edge p-8 text-center text-muted">
    {Icon && <Icon aria-hidden size={32} strokeWidth={1.5} className="mx-auto mb-3 text-pine" />}
    {children}
  </div>
);

/** A short message with an icon: good news, a warning, or a problem. */
export const Alert = ({ kind, children, className = "" }: { kind: "good" | "warn" | "bad"; children: ReactNode; className?: string }) => {
  const Icon = { good: CircleCheck, warn: CircleAlert, bad: TriangleAlert }[kind];
  const look = { good: "bg-leaf-soft text-leaf", warn: "bg-ochre-soft text-ochre-ink", bad: "bg-danger-soft text-danger" }[kind];
  return (
    <div role={kind === "bad" ? "alert" : kind === "good" ? "status" : undefined} className={`note text-left ${look} ${className}`}>
      <Icon aria-hidden size={21} strokeWidth={1.9} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
    </div>
  );
};

export function ErrorState({ code = "offline", onRetry }: { code?: string; onRetry?: () => void }) {
  const { t } = useLang();
  return (
    <div role="alert" className="card mx-auto my-8 max-w-xl space-y-4 text-center">
      <TriangleAlert aria-hidden size={32} strokeWidth={1.6} className="mx-auto text-danger" />
      <p>{t(`error.${code}` as Key)}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn btn-quiet">
          {t("action.retry")}
        </button>
      )}
    </div>
  );
}

/** Green page head with a title and, on the desks, a few numbers. */
export const PageHead = ({ title, sub, figures = [] }: { title: ReactNode; sub?: ReactNode; figures?: { n: ReactNode; text: string; hot?: boolean }[] }) => (
  <section className="relative overflow-hidden bg-pine py-7 text-white">
    <Rosette size={520} className="-top-48 -right-16 text-[#7fb39b]/20" />
    <div className="wrap relative flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-[1.1] font-extrabold tracking-tight sm:text-[2.5rem]">{title}</h1>
        {sub && <p className="mt-2 text-mist">{sub}</p>}
      </div>
      {figures.length > 0 && (
        <dl className="flex flex-wrap gap-x-9 gap-y-3">
          {figures.map((f) => (
            <div key={f.text} className="flex flex-col-reverse">
              <dt className="text-[15px] text-mist">{f.text}</dt>
              <dd className={`text-[2rem] leading-tight font-extrabold tracking-tight ${f.hot ? "text-[#f0b955]" : ""}`}>{f.n}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  </section>
);
