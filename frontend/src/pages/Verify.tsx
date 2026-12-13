import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Banknote, Briefcase, CalendarDays, Check, ChevronDown, ExternalLink, FileCheck2, Globe, Lock, Phone, Search, Share2, Users, Wallet, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Alert, ErrorState, Loading, Rosette, Rows, VerdictBanner, type Row } from "../components/ui";
import { ApiError, explorerTx, get, type JobCheck } from "../lib/api";
import { date, money, short } from "../lib/format";
import { useLang, type Key } from "../lib/i18n";

export const useJobCheck = (id: string | null | undefined) =>
  useQuery({
    queryKey: ["verify", id],
    queryFn: () => get<JobCheck>(`/verify/job/${encodeURIComponent(id!)}`),
    enabled: !!id,
  });

export default function Verify() {
  const { jobId = "" } = useParams();
  const { t } = useLang();
  const { data, error, isPending, refetch } = useJobCheck(jobId);

  if (isPending) return <Loading text={t("verify.checking")} />;
  const missing = error instanceof ApiError && error.status === 404;
  if (!missing && (error || !data)) return <ErrorState onRetry={refetch} />;
  return (
    <>
      {missing || !data ? <VerdictBanner verdict="HIGH_RISK" title={t("verify.missing.title")} text={t("verify.missing.text", { id: jobId })} /> : <VerdictBanner verdict={data.verdict} />}
      {data && <Checked check={data} />}
      <div className="wrap space-y-5 py-5 sm:py-8">
        {missing && (
          <div className="max-w-md">
            <CallSlbfe />
          </div>
        )}
        {data && <Answer check={data} />}
        <Link className="act" to="/">
          <Search aria-hidden size={17} />
          {t("verify.other")}
        </Link>
      </div>
    </>
  );
}

const CallSlbfe = () => {
  const { t } = useLang();
  return (
    <a href="tel:1989" className="btn min-h-14 w-full border-ink bg-ink text-lg !font-bold text-white">
      <Phone aria-hidden size={20} />
      {t("verify.call")}
    </a>
  );
};

/** What was looked at, one tick after the other. Every line comes from the answer, nothing is decoration. */
function Checked({ check }: { check: JobCheck }) {
  const { t, lang } = useLang();
  const { job, licence, complaints, advanced } = check;
  const approved = job.status === "Active";
  const active = licence?.status === "Active";
  const items: [ok: boolean, text: string, sub: string][] = [
    [approved, t(approved ? "check.job.ok" : "check.job.bad"), advanced.job?.txHash ? t("check.receipt", { hash: short(advanced.job.txHash, 6, 4) }) : advanced.source === "db" ? t("advanced.sample") : t("check.no_receipt")],
    [active, t(active ? "check.licence.ok" : "check.licence.bad"), licence ? `${licence.licence_no}${active && licence.expires_at ? `. ${t("licence.active_until", { date: date(licence.expires_at, lang) })}` : ""}` : ""],
    ...(advanced.job?.onChain ? [[!!advanced.job.hashMatches, t(advanced.job.hashMatches ? "check.details.ok" : "check.details.bad"), t(advanced.job.hashMatches ? "advanced.match" : "advanced.no_match")] as [boolean, string, string]] : []),
    [complaints === 0, complaints ? t("check.complaints.bad", { count: complaints }) : t("check.complaints.ok"), t("check.complaints.sub")],
  ];
  return (
    <section className="border-b border-line bg-white">
      <div aria-hidden className="loadbar" />
      <ul aria-label={t("check.title")} className="wrap grid gap-x-7 gap-y-3.5 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([ok, text, sub], i) => (
          <li key={text} className="flex items-start gap-3">
            <span className={`grid size-7 shrink-0 animate-pop place-items-center rounded-full text-white ${ok ? "bg-leaf" : "bg-danger"}`} style={{ animationDelay: `${350 + i * 260}ms` }}>
              {ok ? <Check aria-hidden size={17} strokeWidth={3} /> : <X aria-hidden size={17} strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              <span className="block leading-tight font-bold">{text}</span>
              <span className="block text-sm wrap-anywhere text-muted">{sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Answer({ check }: { check: JobCheck }) {
  const { t, lang } = useLang();
  const { job, licence, verdict } = check;
  const active = licence?.status === "Active";
  const good = verdict === "VERIFIED";
  const rows: Row[] = [
    { icon: Globe, label: t("label.country"), value: job.country },
    { icon: Banknote, label: t("label.salary"), value: money(job.salary, job.currency) },
    { icon: Wallet, label: t("label.fee_cap"), value: money(job.fee_cap, "LKR") },
    { icon: Briefcase, label: t("label.employer"), value: job.employer },
    ...(job.expires_at && job.status === "Active" ? [{ icon: CalendarDays, label: t("label.valid_until"), value: date(job.expires_at, lang) }] : []),
  ];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem] lg:gap-6">
      {/* On a phone the thing to do comes first, then the details. */}
      <div className="min-w-0 space-y-4 lg:order-2">
        {good ? (
          <section className="relative overflow-hidden rounded-[10px] bg-pine p-5 text-white sm:p-6">
            <Rosette size={300} className="-top-28 -right-28 text-[#7fb39b]/25" />
            <div className="relative">
              <Lock aria-hidden size={28} strokeWidth={1.8} className="text-ochre" />
              <h2 className="mt-3 text-2xl leading-tight font-bold tracking-tight">{t("pay.card.title")}</h2>
              <p className="mt-2 mb-5 text-mist">{t("pay.card.text")}</p>
              <Link to={`/worker?job=${job.id}`} className="btn btn-ochre min-h-13 w-full text-[17px]">
                {t("verify.pay")}
                <ArrowRight aria-hidden size={18} />
              </Link>
            </div>
          </section>
        ) : (
          <>
            {check.reason_codes.length > 0 && (
              <section className="card">
                <h2 className="text-xl font-bold">{t("verify.why")}</h2>
                <ul className="mt-1 divide-y divide-line">
                  {check.reason_codes.map((c) => (
                    <li key={c} className="flex gap-3 py-3">
                      <X aria-hidden size={19} strokeWidth={2.4} className="mt-0.5 shrink-0 text-danger" />
                      {t(`reason.${c}` as Key)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <CallSlbfe />
          </>
        )}
        {good && <AskedTooMuch cap={Number(job.fee_cap)} />}
        {good && (
          <a
            className="btn btn-quiet w-full"
            href={`https://wa.me/?text=${encodeURIComponent(`${t("share.text", { job: job.job_title, country: job.country })} ${location.origin}/verify/${job.id}?lang=${lang}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Share2 aria-hidden size={18} className="shrink-0" />
            {t("share.button")}
          </a>
        )}
      </div>
      <div className="min-w-0 space-y-4 lg:space-y-5">
        <section className="card">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-5 border-b-2 border-pine pb-3">
            <h2 className="text-[1.35rem] leading-tight font-bold tracking-tight sm:text-[1.7rem]">{job.job_title}</h2>
            <p className="font-semibold text-muted tabular-nums">{job.id}</p>
          </div>
          <Rows rows={rows} />
        </section>
        <section className="card">
          <h2 className="mb-1 text-lg leading-snug font-bold sm:text-xl">{licence?.name ?? t("label.agency")}</h2>
          <Rows
            rows={[
              {
                icon: FileCheck2,
                label: t("label.licence"),
                value: active && licence.expires_at ? t("licence.active_until", { date: date(licence.expires_at, lang) }) : t("licence.not_active", { status: licence?.status ?? "?" }),
                tone: active ? "good" : "bad",
              },
              { icon: Users, label: t("label.complaints"), value: check.complaints, tone: check.complaints ? "bad" : undefined },
            ]}
          />
        </section>
        <Proof check={check} />
      </div>
    </div>
  );
}

/** The quickest way to notice overcharging: type what the agency asked for. */
function AskedTooMuch({ cap }: { cap: number }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const asked = Number(text.replace(/[^0-9.]/g, ""));
  return (
    <section className="card">
      <label htmlFor="asked" className="block text-xl leading-tight font-bold tracking-tight">
        {t("ask.title")}
      </label>
      <p className="mt-1.5 mb-3 text-[15px] text-muted">{t("ask.limit", { cap: money(cap, "LKR") })}</p>
      <div className="flex items-center overflow-hidden rounded-lg border border-edge focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ochre">
        <span className="px-3.5 font-semibold text-muted">LKR</span>
        <input id="asked" inputMode="numeric" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" className="min-h-12 min-w-0 flex-1 text-lg font-semibold outline-none" />
      </div>
      <div aria-live="polite">
        {asked > cap && (
          <Alert key="over" kind="bad" className="mt-3 animate-up font-semibold">
            {t("ask.over", { amount: money(asked - cap, "LKR") })}
          </Alert>
        )}
        {asked > 0 && asked <= cap && (
          <Alert key="fine" kind="good" className="mt-3 animate-up font-semibold">
            {t("ask.fine")}
          </Alert>
        )}
      </div>
    </section>
  );
}

function Proof({ check }: { check: JobCheck }) {
  const { t } = useLang();
  const { job, licence, source, details_hash } = check.advanced;
  const out = (href: string, text: string) => (
    <a className="link inline-flex min-h-8 items-center gap-1.5 font-mono text-sm" href={href} target="_blank" rel="noreferrer">
      {text}
      <ExternalLink aria-hidden size={14} />
    </a>
  );
  const rows: [string, ReactNode][] = [
    [t("advanced.job_receipt"), job?.txHash && out(explorerTx(job.txHash), short(job.txHash))],
    [t("advanced.licence_receipt"), licence?.txHash && out(explorerTx(licence.txHash), short(licence.txHash))],
    [t("advanced.token"), job?.links && out(job.links.token, short(job.unit ?? ""))],
    [t("advanced.hash"), <span className="font-mono text-sm">{short(details_hash)}</span>],
  ];
  return (
    <details className="card group">
      <summary className="-m-5 flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 p-5 font-semibold sm:-m-6 sm:px-6 [&::-webkit-details-marker]:hidden">
        {t("advanced.title")}
        <ChevronDown aria-hidden size={20} className="text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-5 space-y-3 border-t border-line pt-4">
        <p>{source === "chain" ? t("advanced.signed") : t("advanced.sample")}</p>
        {job?.onChain && <Alert kind={job.hashMatches ? "good" : "bad"}>{t(job.hashMatches ? "advanced.match" : "advanced.no_match")}</Alert>}
        <dl className="divide-y divide-line">
          {rows.map(
            ([k, v]) =>
              v && (
                <div key={k} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                  <dt className="text-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
    </details>
  );
}
