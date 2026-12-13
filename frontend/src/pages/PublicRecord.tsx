import { useQuery } from "@tanstack/react-query";
import { ExternalLink, ScrollText } from "lucide-react";
import { Link } from "react-router";
import { ActIcon } from "../components/office";
import { EmptyState, ErrorState, Loading, PageHead } from "../components/ui";
import { explorerTx, get, type PublicAct } from "../lib/api";
import { dateTime } from "../lib/format";
import { useLang, type Key } from "../lib/i18n";

/** What SLBFE decided, for everybody to see, with the proof next to each line. */
export default function PublicRecord() {
  const { t, lang } = useLang();
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["public-record"], queryFn: () => get<PublicAct[]>("/activity/public") });
  return (
    <>
      <PageHead title={t("record.title")} sub={t("record.sub")} />
      <div className="wrap py-6 sm:py-9">
        {isPending ? (
          <Loading text="…" />
        ) : error ? (
          <ErrorState onRetry={refetch} />
        ) : !data.length ? (
          <EmptyState icon={ScrollText}>{t("record.empty")}</EmptyState>
        ) : (
          <ol className="max-w-4xl divide-y divide-line rounded-[10px] border border-line bg-white px-5">
            {data.map((a, i) => (
              <li key={a.n} className="flex animate-up items-start gap-3.5 py-4" style={{ animationDelay: `${Math.min(i, 10) * 60}ms` }}>
                <ActIcon action={a.action} />
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-bold">{t(`record.${a.action}` as Key)}</p>
                  <p className="text-muted">
                    {a.action === "job_approved" ? (
                      <Link className="link" to={`/verify/${a.subject}`}>
                        {a.subject}
                      </Link>
                    ) : (
                      a.subject
                    )}
                    {a.agency && `, ${a.agency}`}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-4 text-sm text-muted">
                    {dateTime(a.at, lang)}
                    <a className="inline-flex min-h-9 items-center gap-1.5 underline underline-offset-4 hover:text-ink" href={explorerTx(a.tx_hash)} target="_blank" rel="noreferrer">
                      {t("record.proof")}
                      <ExternalLink aria-hidden size={14} />
                    </a>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
