import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, CircleAlert, ExternalLink, EyeOff, FileText, Lock, LockKeyhole, PlaneTakeoff, Stamp, Undo2, Wallet as WalletIcon, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ActionButton } from "../components/ActionButton";
import { Countdown, FlightPath, MoneySplit, StepTimeline } from "../components/FeePath";
import { EmptyState, ErrorState, Loading, Rosette, StatusPill, VerdictBanner } from "../components/ui";
import { WalletPicker } from "../components/WalletPicker";
import { explorerTx, get, type Escrow, type Job, type Licence } from "../lib/api";
import { ada, date, dateTime } from "../lib/format";
import { useLang } from "../lib/i18n";
import { newEscrowSecret } from "../lib/secrets";
import { useWallet } from "../lib/wallet";
import { useJobCheck } from "./Verify";

const ReportForm = lazy(() => import("../components/ReportForm"));

const REFUND_AFTER_DAYS = 14;
const VISA_SHARE = 30; // same as VISA_SHARE_BPS in the backend

export default function Worker() {
  const { t } = useLang();
  const { wallet } = useWallet();
  const [params] = useSearchParams();
  const jobId = params.get("job");
  return (
    <>
      {jobId && <PayCard jobId={jobId} />}
      {(wallet || !jobId) && (
        <div className="wrap py-6 sm:py-9">
          <h1 className="mb-5 text-[1.7rem] leading-tight font-extrabold tracking-tight sm:text-[2.4rem]">{t("worker.title")}</h1>
          {wallet ? <MyPayments pkh={wallet.pkh} /> : <ConnectCard />}
        </div>
      )}
    </>
  );
}

function ConnectCard() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <EmptyState icon={WalletIcon}>
      <p>{t("worker.connect")}</p>
      <button className="btn btn-primary mt-4" onClick={() => setOpen(true)}>
        {t("nav.connect")}
      </button>
      {open && <WalletPicker onClose={() => setOpen(false)} />}
    </EmptyState>
  );
}

function PayCard({ jobId }: { jobId: string }) {
  const { t, lang } = useLang();
  const { wallet } = useWallet();
  const { data, error, isPending, refetch } = useJobCheck(jobId);
  // Fixed when the page opens, so the date the person reads is the date that is signed.
  const [opened] = useState(Date.now);
  const [expired, setExpired] = useState(false);
  const deadline = expired ? opened - 10 * 60_000 : opened + REFUND_AFTER_DAYS * 86_400_000;
  if (isPending) return <Loading text={t("verify.checking")} />;
  if (error || !data) return <ErrorState onRetry={refetch} />;
  const { job, licence } = data;
  if (data.verdict !== "VERIFIED")
    return (
      <>
        <VerdictBanner verdict={data.verdict} text={t("pay.blocked")} />
        <div className="wrap pt-5">
          <Link className="link" to={`/verify/${job.id}`}>
            {job.id}
          </Link>
        </div>
      </>
    );
  const rules: [LucideIcon, ReactNode][] = [
    [Stamp, t("pay.rule1", { share: VISA_SHARE })],
    [PlaneTakeoff, t("pay.rule2")],
    [CalendarDays, t("pay.rule3", { date: date(deadline, lang) })],
  ];
  return (
    <div className="wrap grid items-start gap-5 py-6 sm:py-9 lg:grid-cols-[1fr_24rem]">
      <section className="card">
        <h1 className="text-[1.6rem] leading-tight font-extrabold tracking-tight sm:text-[2.1rem]">{t("pay.title")}</h1>
        <p className="mt-2 flex gap-2 text-muted">
          <BadgeCheck aria-hidden size={21} className="mt-0.5 shrink-0 text-leaf" />
          {job.job_title}, {job.country}. {licence?.name}
        </p>
        <ul className="mt-4 divide-y divide-line border-t-2 border-pine">
          {rules.map(([Icon, text], i) => (
            <li key={i} className="flex gap-3.5 py-3.5">
              <Icon aria-hidden size={21} strokeWidth={1.8} className="mt-0.5 shrink-0 text-pine" />
              {text}
            </li>
          ))}
        </ul>
        <div className="note mt-2 bg-ochre-soft text-[15px]">
          <CircleAlert aria-hidden size={21} className="mt-0.5 shrink-0 text-ochre-ink" />
          {t("pay.same_device")}
        </div>
      </section>
      <section className="relative overflow-hidden rounded-[10px] bg-pine p-5 text-white sm:p-6">
        <Rosette size={340} className="-top-32 -right-32 text-[#7fb39b]/25" />
        <div className="relative space-y-4">
          <div>
            <p className="flex items-center gap-2 text-mist">
              <Lock aria-hidden size={18} className="text-ochre" />
              {t("pay.amount")}
            </p>
            <p className="text-[2.9rem] leading-tight font-extrabold tracking-tight">{ada(job.fee_lovelace)} ADA</p>
            <p className="text-sm text-mist">{t("pay.demo", { ada: ada(job.fee_lovelace) })}</p>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-dashed border-white/35 p-3 text-sm text-mist">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ochre" checked={expired} onChange={(e) => setExpired(e.target.checked)} />
            {t("pay.try_refund")}
          </label>
          {wallet ? (
            <ActionButton
              kind="ochre"
              icon={Lock}
              label={t("verify.pay")}
              make={async () => {
                const { escrowId, commitment } = await newEscrowSecret();
                return {
                  path: "/escrows/build-fund",
                  body: { job_order_id: job.id, escrow_id: escrowId, commitment, deadline },
                  report: { kind: "escrow", id: escrowId, action: "fund" },
                };
              }}
            />
          ) : (
            <ConnectButton />
          )}
        </div>
      </section>
    </div>
  );
}

function ConnectButton() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn-ochre min-h-13 w-full" onClick={() => setOpen(true)}>
        <WalletIcon aria-hidden size={18} />
        {t("nav.connect")}
      </button>
      {open && <WalletPicker onClose={() => setOpen(false)} />}
    </>
  );
}

const isOpen = (e: Escrow) => e.stage === "Funded" || e.stage === "VisaIssued";

function MyPayments({ pkh }: { pkh: string }) {
  const { t } = useLang();
  const escrows = useQuery({ queryKey: ["escrows", pkh], queryFn: () => get<Escrow[]>(`/escrows?worker_pkh=${pkh}`) });
  const jobs = useQuery({ queryKey: ["jobs"], queryFn: () => get<Job[]>("/job-orders") });
  const licences = useQuery({ queryKey: ["licences"], queryFn: () => get<Licence[]>("/licences") });
  if (escrows.isPending || jobs.isPending || licences.isPending) return <Loading text="…" />;
  if (escrows.error || jobs.error || licences.error) return <ErrorState onRetry={() => void (escrows.refetch(), jobs.refetch(), licences.refetch())} />;
  const paidAt = (e: Escrow) => Date.parse(e.tx_hashes[0]?.at ?? "") || 0;
  // "Pending" rows were prepared but never paid. Open payments come first.
  const paid = escrows.data.filter((e) => e.stage !== "Pending").sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || paidAt(b) - paidAt(a));
  if (!paid.length)
    return (
      <EmptyState icon={FileText}>
        <p>{t("worker.empty")}</p>
        <Link to="/" className="btn btn-primary mt-4">
          {t("home.check")}
        </Link>
      </EmptyState>
    );
  return (
    <div className="space-y-4">
      {paid.map((e) => {
        const job = jobs.data.find((j) => j.id === e.job_order_id);
        return <PaymentCard key={e.id} escrow={e} job={job} agency={licences.data.find((l) => l.licence_no === job?.licence_no)?.name} />;
      })}
      <div className="grid gap-4 pt-2 text-[15px] md:grid-cols-2">
        <div className="note border border-line bg-white">
          <LockKeyhole aria-hidden size={22} strokeWidth={1.8} className="shrink-0 text-pine" />
          {t("money.only")}
        </div>
        <div className="note bg-ochre-soft">
          <CircleAlert aria-hidden size={22} strokeWidth={1.8} className="shrink-0 text-ochre-ink" />
          {t("pay.same_device")}
        </div>
      </div>
    </div>
  );
}

function PaymentCard({ escrow, job, agency }: { escrow: Escrow; job?: Job; agency?: string }) {
  const { t, lang } = useLang();
  const [reporting, setReporting] = useState(false);
  const open = isOpen(escrow);
  const refundAt = Number(escrow.deadline) + 60_000; // the contract wants a moment past the deadline
  const canRefund = open && Date.now() > refundAt;
  const onTheWay = open || escrow.stage === "Departed";
  return (
    <article className="card !pb-3">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-xl leading-tight font-bold tracking-tight sm:text-2xl">{job?.job_title ?? escrow.job_order_id}</h2>
          {agency && <p className="text-muted">{agency}</p>}
          <p className="text-sm text-muted">
            {ada(escrow.fee)} ADA, {escrow.id}
          </p>
        </div>
        <StatusPill status={escrow.stage} text={escrow.stage === "Pending" ? undefined : t(`stage.${escrow.stage}`)} />
      </header>
      <div className={`mt-5 grid items-center gap-x-9 gap-y-5 ${open ? "lg:grid-cols-[1fr_21rem]" : ""}`}>
        <div className="min-w-0 space-y-5">
          {onTheWay && (
            <div className="mx-auto hidden max-w-3xl sm:block">
              <FlightPath escrow={escrow} place={job?.country} />
            </div>
          )}
          <div className={onTheWay ? "sm:hidden" : ""}>
            <StepTimeline escrow={escrow} />
          </div>
          {open && <MoneySplit escrow={escrow} />}
        </div>
        {open && (
          <Countdown deadline={refundAt}>
            {canRefund && <p className="mb-3 text-[15px] text-mist">{t("refund.open")}</p>}
            <ActionButton
              kind={canRefund ? "ochre" : "ghost"}
              icon={Undo2}
              disabled={!canRefund}
              label={t("refund.button")}
              make={() => ({ path: `/escrows/${escrow.id}/build-refund`, report: { kind: "escrow", id: escrow.id, action: "refund" } })}
            />
          </Countdown>
        )}
      </div>
      <footer className="mt-4 flex flex-wrap items-start justify-between gap-x-5 border-t border-line pt-2">
        <details>
          <summary className="act list-none [&::-webkit-details-marker]:hidden">
            <FileText aria-hidden size={17} />
            {t("receipts.title")} ({escrow.tx_hashes.length})
          </summary>
          <ul className="pb-2">
            {escrow.tx_hashes.map((x) => (
              <li key={x.txHash}>
                <a className="link inline-flex min-h-10 items-center gap-1.5 text-sm" href={explorerTx(x.txHash)} target="_blank" rel="noreferrer">
                  {dateTime(Date.parse(x.at), lang)}
                  <ExternalLink aria-hidden size={14} />
                </a>
              </li>
            ))}
          </ul>
        </details>
        {job && (
          <button className="act text-left" aria-expanded={reporting} onClick={() => setReporting(!reporting)}>
            <EyeOff aria-hidden size={17} className="shrink-0" />
            {t("report.button")}
          </button>
        )}
      </footer>
      {reporting && job && (
        <Suspense fallback={<Loading text="…" />}>
          <ReportForm escrow={escrow} licenceNo={job.licence_no} />
        </Suspense>
      )}
    </article>
  );
}
