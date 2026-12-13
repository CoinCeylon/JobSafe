import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ActionButton } from "../components/ActionButton";
import { StepTimeline } from "../components/StepTimeline";
import { EmptyState, ErrorState, Loading, VerdictBadge } from "../components/ui";
import { WalletPicker } from "../components/WalletPicker";
import { explorerTx, get, type Escrow, type Job } from "../lib/api";
import { ada, date, dateTime, money } from "../lib/format";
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
    <div className="mx-auto max-w-xl space-y-6 px-4 py-6">
      {jobId && <PayCard jobId={jobId} />}
      {(wallet || !jobId) && (
        <>
          <h1 className="text-2xl font-bold">{t("worker.title")}</h1>
          {wallet ? <MyPayments pkh={wallet.pkh} /> : <ConnectCard />}
        </>
      )}
    </div>
  );
}

function ConnectCard() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <EmptyState>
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
      <VerdictBadge verdict={data.verdict} text={t("pay.blocked")}>
        <Link className="link mt-3 inline-block" to={`/verify/${job.id}`}>
          {job.id}
        </Link>
      </VerdictBadge>
    );
  return (
    <section className="card space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("pay.title")}</h1>
        <p className="mt-1 text-slate-700">
          ✅ {job.job_title} · {job.country} · {licence?.name}
        </p>
      </div>
      <div className="rounded-xl bg-brand-soft p-4">
        <p className="text-slate-600">{t("pay.amount")}</p>
        <p className="text-3xl font-extrabold text-brand">{ada(job.fee_lovelace)} ADA</p>
        <p className="text-sm text-slate-600">{t("pay.demo", { ada: ada(job.fee_lovelace) })}</p>
      </div>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>{t("pay.rule1", { share: VISA_SHARE })}</li>
        <li>{t("pay.rule2")}</li>
        <li>{t("pay.rule3", { date: date(deadline, lang) })}</li>
      </ul>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-dashed border-slate-300 p-3 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={expired} onChange={(e) => setExpired(e.target.checked)} />
        {t("pay.try_refund")}
      </label>
      {wallet ? (
        <ActionButton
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
        <ConnectCard />
      )}
      <p className="text-sm text-muted">{t("pay.same_device")}</p>
    </section>
  );
}

function MyPayments({ pkh }: { pkh: string }) {
  const { t } = useLang();
  const escrows = useQuery({ queryKey: ["escrows", pkh], queryFn: () => get<Escrow[]>(`/escrows?worker_pkh=${pkh}`) });
  const jobs = useQuery({ queryKey: ["jobs"], queryFn: () => get<Job[]>("/job-orders") });
  if (escrows.isPending || jobs.isPending) return <Loading text="…" />;
  if (escrows.error || jobs.error) return <ErrorState onRetry={() => void (escrows.refetch(), jobs.refetch())} />;
  const paidAt = (e: Escrow) => Date.parse(e.tx_hashes[0]?.at ?? "") || 0;
  // "Pending" rows were prepared but never paid.
  const paid = escrows.data.filter((e) => e.stage !== "Pending").sort((a, b) => paidAt(b) - paidAt(a));
  if (!paid.length) return <EmptyState>{t("worker.empty")}</EmptyState>;
  return (
    <div className="space-y-4">
      {paid.map((e) => (
        <PaymentCard key={e.id} escrow={e} job={jobs.data.find((j) => j.id === e.job_order_id)} />
      ))}
    </div>
  );
}

function PaymentCard({ escrow, job }: { escrow: Escrow; job?: Job }) {
  const { t, lang } = useLang();
  const [reporting, setReporting] = useState(false);
  const locked = escrow.stage === "Funded" || escrow.stage === "VisaIssued";
  const refundAt = Number(escrow.deadline) + 60_000; // the contract wants a moment past the deadline
  const canRefund = locked && Date.now() > refundAt;
  return (
    <article className="card space-y-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-lg font-bold">{job?.job_title ?? escrow.job_order_id}</h2>
        <p className="text-muted">
          {job && `${job.country} · ${money(job.salary, job.currency)} · `}
          {ada(escrow.fee)} ADA
        </p>
      </header>
      <StepTimeline escrow={escrow} />
      {locked && (
        <div className="space-y-2">
          <p className="text-sm text-slate-700">{canRefund ? t("refund.open") : t("refund.opens", { date: dateTime(refundAt, lang) })}</p>
          <ActionButton
            kind={canRefund ? "primary" : "quiet"}
            disabled={!canRefund}
            label={t("refund.button")}
            make={() => ({ path: `/escrows/${escrow.id}/build-refund`, report: { kind: "escrow", id: escrow.id, action: "refund" } })}
          />
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-2 border-t border-slate-100 pt-2 text-sm">
        <details>
          <summary className="cursor-pointer py-3 text-muted">{t("receipts.title")}</summary>
          <ul>
            {escrow.tx_hashes.map((x) => (
              <li key={x.txHash}>
                <a className="link inline-block py-1" href={explorerTx(x.txHash)} target="_blank" rel="noreferrer">
                  {dateTime(Date.parse(x.at), lang)} ↗
                </a>
              </li>
            ))}
          </ul>
        </details>
        {job && (
          <button className="link min-h-11 cursor-pointer text-left" aria-expanded={reporting} onClick={() => setReporting(!reporting)}>
            {t("report.button")}
          </button>
        )}
      </div>
      {reporting && job && (
        <Suspense fallback={<Loading text="…" />}>
          <ReportForm escrow={escrow} licenceNo={job.licence_no} />
        </Suspense>
      )}
    </article>
  );
}
