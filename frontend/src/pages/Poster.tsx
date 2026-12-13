import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router";
import { ErrorState, Loading } from "../components/ui";
import { date, money } from "../lib/format";
import { translate } from "../lib/i18n";
import { useJobCheck } from "./Verify";

const site = () => import.meta.env.VITE_FRONTEND_URL || location.origin;

/** One A4 page. "Save as PDF" in the print window gives a file for WhatsApp or Facebook. */
export default function Poster() {
  const { jobId } = useParams();
  const { data, error, isPending, refetch } = useJobCheck(jobId);
  if (isPending) return <Loading text="Loading…" />;
  if (error || !data) return <ErrorState onRetry={refetch} />;
  const { job, licence } = data;
  if (data.verdict !== "VERIFIED") return <p className="p-10 text-center">This job is not SLBFE-approved right now, so it has no poster.</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6 print:max-w-none print:p-0">
      <div className="no-print flex flex-wrap justify-between gap-3">
        <Link to="/agency" className="btn btn-quiet">
          ← Agency desk
        </Link>
        <button onClick={() => print()} className="btn btn-primary">
          Print or save as PDF
        </button>
      </div>
      <article className="border-4 border-brand bg-white text-center [print-color-adjust:exact]">
        <p className="bg-brand py-3 text-xl font-bold text-white">✓ SLBFE-approved · JobSafe</p>
        <div className="space-y-5 p-6 sm:p-8">
          <h1 className="text-4xl leading-tight font-extrabold text-balance">{job.job_title}</h1>
          <p className="text-2xl">
            {job.country} · <strong>{money(job.salary, job.currency)}</strong> / month
          </p>
          <QRCodeSVG value={`${site()}/verify/${job.id}`} size={280} level="M" marginSize={2} className="mx-auto h-auto max-w-full" title={`Verify ${job.id}`} />
          <p className="text-2xl font-bold">{job.id}</p>
          <div className="space-y-1 text-2xl font-bold text-brand">
            {(["si", "ta", "en"] as const).map((l) => (
              <p key={l} lang={l}>
                {translate(l, "poster.scan")}
              </p>
            ))}
          </div>
          <p className="text-slate-700">
            {licence?.name} · Licence {licence?.licence_no}
            <br />
            Highest fee allowed: {money(job.fee_cap, "LKR")}
            {job.expires_at && ` · Approval valid until ${date(job.expires_at, "en")}`}
            <br />
            SLBFE hotline 1989
          </p>
        </div>
      </article>
    </div>
  );
}
