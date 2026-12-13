import { ArrowLeft, BadgeCheck, Printer, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router";
import { Alert, ErrorState, Loading, Rosette } from "../components/ui";
import { date, money } from "../lib/format";
import { translate } from "../lib/i18n";
import { Desk } from "./SignIn";
import { useJobCheck } from "./Verify";

const site = () => import.meta.env.VITE_FRONTEND_URL || location.origin;

/** One A4 page. "Save as PDF" in the print window gives a file for WhatsApp or Facebook. */
export default function Poster() {
  const { jobId = "" } = useParams();
  return <Desk role="agency">{() => <PosterPage jobId={jobId} />}</Desk>;
}

function PosterPage({ jobId }: { jobId: string }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6 print:max-w-none print:p-0">
      <div className="no-print flex flex-wrap justify-between gap-3">
        <Link to="/agency" className="btn btn-quiet">
          <ArrowLeft aria-hidden size={18} />
          Agency desk
        </Link>
        <button onClick={() => print()} className="btn btn-primary">
          <Printer aria-hidden size={18} />
          Print or save as PDF
        </button>
      </div>
      <PosterSheet jobId={jobId} />
    </div>
  );
}

/** Drawn only for a job that SLBFE approves right now, so an old poster page never shows a false approval. */
export function PosterSheet({ jobId, small = false }: { jobId: string; small?: boolean }) {
  const { data, error, isPending, refetch } = useJobCheck(jobId);
  if (isPending) return <Loading text="Loading…" />;
  if (error || !data) return <ErrorState onRetry={refetch} />;
  const { job, licence } = data;
  if (data.verdict !== "VERIFIED") return <Alert kind="warn">This job is not SLBFE-approved right now, so it has no poster.</Alert>;
  const size = (big: string, little: string) => (small ? little : big);
  return (
    <article className="overflow-hidden rounded-md border border-line bg-white text-center [print-color-adjust:exact] print:rounded-none print:border-2 print:border-pine">
      <header className={`relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 overflow-hidden bg-pine text-white ${size("px-8 py-6", "px-5 py-4")}`}>
        <Rosette size={size("420", "240") === "420" ? 420 : 240} className="-top-28 -right-16 text-[#7fb39b]/30" />
        <span className={`relative inline-flex items-center gap-2.5 font-bold ${size("text-3xl", "text-lg")}`}>
          <ShieldCheck aria-hidden size={small ? 23 : 36} className="text-ochre" />
          JobSafe
        </span>
        <span className={`relative inline-flex items-center gap-2 font-semibold ${size("text-xl", "text-[15px]")}`}>
          <BadgeCheck aria-hidden size={small ? 18 : 26} />
          SLBFE approved
        </span>
      </header>
      <div className={size("p-8 sm:p-10", "px-5 py-6")}>
        {/* The page title on its own page, a normal line inside the desk. */}
        <p role="heading" aria-level={small ? 3 : 1} className={`leading-[1.1] font-extrabold tracking-tight text-balance ${size("text-4xl sm:text-5xl", "text-2xl")}`}>
          {job.job_title}
        </p>
        <p className={size("mt-3 mb-7 text-2xl", "mt-1.5 mb-4 text-lg")}>
          {job.country}, <b>{money(job.salary, job.currency)}</b> a month
        </p>
        <QRCodeSVG value={`${site()}/verify/${job.id}`} size={small ? 180 : 300} level="M" marginSize={1} fgColor="#14211b" className="mx-auto h-auto max-w-full" title={`Verify ${job.id}`} />
        <p className={`font-bold tabular-nums ${size("mt-4 mb-6 text-3xl", "mt-2 mb-3 text-lg")}`}>{job.id}</p>
        <div className={`font-semibold text-pine ${size("space-y-1 text-2xl", "")}`}>
          {(["si", "ta", "en"] as const).map((l) => (
            <p key={l} lang={l}>
              {translate(l, "poster.scan")}
            </p>
          ))}
        </div>
      </div>
      <footer className={`border-t border-line text-muted ${size("px-8 py-5", "px-5 py-3 text-[13px]")}`}>
        {licence?.name}, licence {licence?.licence_no}
        <br />
        Highest fee {money(job.fee_cap, "LKR")}
        {job.expires_at && `. Approved until ${date(job.expires_at, "en")}`}. SLBFE hotline 1989
      </footer>
    </article>
  );
}
