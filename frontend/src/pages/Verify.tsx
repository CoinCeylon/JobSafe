import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ErrorState, InfoCard, Loading, VerdictBadge } from "../components/ui";
import { ApiError, explorerTx, get, type JobCheck } from "../lib/api";
import { date, money, short } from "../lib/format";
import { useLang, type Key } from "../lib/i18n";

export const useJobCheck = (id: string | null | undefined) =>
  useQuery({
    queryKey: ["verify", id],
    queryFn: () => get<JobCheck>(`/verify/job/${encodeURIComponent(id!)}`),
    enabled: !!id,
    retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status === 404),
  });

export default function Verify() {
  const { jobId = "" } = useParams();
  const { t, lang } = useLang();
  const { data, error, isPending, refetch } = useJobCheck(jobId);

  let body: ReactNode;
  if (isPending) body = <Loading text={t("verify.checking")} />;
  else if (error instanceof ApiError && error.status === 404)
    body = <VerdictBadge verdict="HIGH_RISK" title={t("verify.missing.title")} text={t("verify.missing.text", { id: jobId })} />;
  else if (error || !data) body = <ErrorState onRetry={refetch} />;
  else {
    const { job, licence } = data;
    const active = licence?.status === "Active";
    body = (
      <>
        <VerdictBadge verdict={data.verdict}>
          {data.reason_codes.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 font-medium">
              {data.reason_codes.map((c) => (
                <li key={c}>{t(`reason.${c}` as Key)}</li>
              ))}
            </ul>
          )}
        </VerdictBadge>
        {data.verdict === "VERIFIED" && (
          <Link to={`/worker?job=${job.id}`} className="btn btn-primary w-full text-lg">
            {t("verify.pay")}
          </Link>
        )}
        <InfoCard
          title={job.job_title}
          rows={[
            [t("label.country"), job.country],
            [t("label.salary"), money(job.salary, job.currency)],
            [t("label.fee_cap"), money(job.fee_cap, "LKR")],
            [t("label.employer"), job.employer],
            ...(job.expires_at && job.status === "Active" ? [[t("label.valid_until"), date(job.expires_at, lang)] as [ReactNode, ReactNode]] : []),
          ]}
        />
        <InfoCard
          title={licence?.name ?? t("label.agency")}
          rows={[
            [
              t("label.licence"),
              <span className={active ? "text-green-800" : "text-red-700"}>
                {active && licence.expires_at ? t("licence.active_until", { date: date(licence.expires_at, lang) }) : t("licence.not_active", { status: licence?.status ?? "—" })}
              </span>,
            ],
            [t("label.complaints"), <span className={data.complaints ? "text-red-700" : undefined}>{data.complaints}</span>],
          ]}
        />
        <AdvancedDrawer check={data} />
      </>
    );
  }
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-6">
      {body}
      <p className="text-center">
        <Link className="link inline-block py-2" to="/">
          {t("verify.other")}
        </Link>
      </p>
    </div>
  );
}

function AdvancedDrawer({ check }: { check: JobCheck }) {
  const { t } = useLang();
  const { job, licence, source, details_hash } = check.advanced;
  const receipt = (hash?: string) =>
    hash && (
      <a className="link font-mono" href={explorerTx(hash)} target="_blank" rel="noreferrer">
        {short(hash)} ↗
      </a>
    );
  const rows: [string, ReactNode][] = [
    [t("advanced.job_receipt"), receipt(job?.txHash)],
    [t("advanced.licence_receipt"), receipt(licence?.txHash)],
    [
      t("advanced.token"),
      job?.links && (
        <a className="link font-mono" href={job.links.token} target="_blank" rel="noreferrer">
          {short(job.unit ?? "")} ↗
        </a>
      ),
    ],
    [t("advanced.hash"), <span className="font-mono">{short(details_hash)}</span>],
  ];
  return (
    <details className="card group">
      <summary className="-m-5 flex min-h-11 cursor-pointer items-center gap-2 p-5 font-semibold">
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ▸
        </span>
        {t("advanced.title")}
      </summary>
      <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
        <p>{source === "chain" ? t("advanced.signed") : t("advanced.sample")}</p>
        {job?.onChain && (
          <p className={`font-semibold ${job.hashMatches ? "text-green-800" : "text-red-700"}`}>
            {job.hashMatches ? `✓ ${t("advanced.match")}` : `✗ ${t("advanced.no_match")}`}
          </p>
        )}
        <dl className="space-y-2">
          {rows.map(
            ([k, v]) =>
              v && (
                <div key={k} className="flex flex-wrap justify-between gap-x-4">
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
