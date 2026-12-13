import type { ReactNode } from "react";
import type { Verdict } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";

const LOOK: Record<Verdict, { icon: string; box: string }> = {
  VERIFIED: { icon: "✅", box: "border-verified bg-green-50 text-green-900" },
  CAUTION: { icon: "🟡", box: "border-caution bg-amber-50 text-amber-950" },
  HIGH_RISK: { icon: "⚠️", box: "border-danger bg-red-50 text-red-900" },
};

/** The answer, before anything else on the page. Never colour alone: icon + word + sentence. */
export function VerdictBadge({ verdict, title, text, children }: { verdict: Verdict; title?: string; text?: string; children?: ReactNode }) {
  const { t } = useLang();
  const { icon, box } = LOOK[verdict];
  return (
    <section role="status" className={`rounded-2xl border-2 p-4 sm:p-5 ${box}`}>
      <div className="flex items-start gap-2 sm:gap-3">
        <span aria-hidden className="text-3xl leading-none sm:text-4xl">
          {icon}
        </span>
        <div>
          <h1 className="text-[1.75rem] leading-tight font-extrabold text-balance">{title ?? t(`verdict.${verdict}.title`)}</h1>
          <p className="mt-1.5 text-lg">{text ?? t(`verdict.${verdict}.text`)}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export const InfoCard = ({ title, rows }: { title?: ReactNode; rows: [ReactNode, ReactNode][] }) => (
  <section className="card">
    {title && <h2 className="mb-2 text-xl font-bold">{title}</h2>}
    <dl className="divide-y divide-slate-100">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex flex-wrap justify-between gap-x-4 py-2.5">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  </section>
);

const PILL: Record<string, string> = {
  Active: "bg-green-100 text-green-900",
  Departed: "bg-green-100 text-green-900",
  Suspended: "bg-red-100 text-red-900",
  Revoked: "bg-red-100 text-red-900",
  Tampered: "bg-red-100 text-red-900",
  Pending: "bg-amber-100 text-amber-950",
  Funded: "bg-indigo-100 text-indigo-900",
  VisaIssued: "bg-indigo-100 text-indigo-900",
};
const STATUS_TEXT: Record<string, string> = { VisaIssued: "Visa issued", Funded: "Fee locked" };
export const StatusPill = ({ status }: { status: string }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${PILL[status] ?? "bg-slate-100 text-slate-700"}`}>
    {STATUS_TEXT[status] ?? status}
  </span>
);

export const Spinner = () => <span aria-hidden className="size-5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />;

export const Loading = ({ text }: { text: string }) => (
  <p role="status" className="flex items-center justify-center gap-3 py-12 text-muted">
    <Spinner /> {text}
  </p>
);

export const EmptyState = ({ children }: { children: ReactNode }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-muted">{children}</div>
);

export function ErrorState({ code = "offline", onRetry }: { code?: string; onRetry?: () => void }) {
  const { t } = useLang();
  return (
    <div role="alert" className="card space-y-3 border-red-200 text-center">
      <p>{t(`error.${code}` as Key)}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn btn-quiet">
          {t("action.retry")}
        </button>
      )}
    </div>
  );
}
