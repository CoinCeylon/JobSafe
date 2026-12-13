import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Activity, Ban, Building2, CircleCheck, Download, EyeOff, FileCheck2, Filter, Lock, PlaneTakeoff, Scale, ShieldAlert, ShieldCheck, Stamp, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { ActionButton } from "../components/ActionButton";
import { AnonymousReports } from "../components/AnonymousReports";
import { ActIcon, actOf, ActionTable, Proof, proofOf, SearchBox, TwoLines, WalletCheck } from "../components/office";
import { Alert, ErrorState, Loading, PageHead, Rows, StatusPill, type Row } from "../components/ui";
import { api, get, type ActivityLog, type Config, type Escrow, type Job, type Licence } from "../lib/api";
import { ada, date, dateTime, money, short } from "../lib/format";
import type { Session } from "../lib/session";
import { useWallet } from "../lib/wallet";
import { Desk } from "./SignIn";

const TABS = [
  ["jobs", "Job approvals", FileCheck2],
  ["licences", "Licences", Building2],
  ["escrows", "Fee payments", Lock],
  ["midnight", "Anonymous reports", EyeOff],
  ["activity", "Activity log", Activity],
] as const satisfies readonly (readonly [string, string, LucideIcon])[];
type Tab = (typeof TABS)[number][0];
const isOpen = (e: Escrow) => e.stage === "Funded" || e.stage === "VisaIssued";
const firstAt = (e: Escrow) => Date.parse(e.tx_hashes[0]?.at ?? "") || 0;
/** Still in the contract: all of it, or what is left after the visa share. */
const lockedIn = (e: Escrow) => (e.stage === "Funded" ? Number(e.fee) : Number(e.fee) - Math.floor((Number(e.fee) * e.visa_share_bps) / 10_000));

export default function Slbfe() {
  return <Desk role="slbfe">{(session) => <OfficerDesk session={session} />}</Desk>;
}

function OfficerDesk({ session }: { session: Session }) {
  const { wallet } = useWallet();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(([x]) => x === params.get("tab"))?.[0] ?? "jobs";
  const config = useQuery({ queryKey: ["config"], queryFn: () => get<Config>("/config") });
  const licences = useQuery({ queryKey: ["licences"], queryFn: () => get<Licence[]>("/licences") });
  const jobs = useQuery({ queryKey: ["jobs"], queryFn: () => get<Job[]>("/job-orders") });
  const escrows = useQuery({ queryKey: ["escrows"], queryFn: () => get<Escrow[]>("/escrows") });
  const log = useQuery({ queryKey: ["activity"], queryFn: () => get<ActivityLog>("/activity") });
  const all = [config, licences, jobs, escrows];
  if (all.some((q) => q.isPending)) return <Loading text="Loading…" />;
  if (!config.data || !licences.data || !jobs.data || !escrows.data) return <ErrorState onRetry={() => all.forEach((q) => void q.refetch())} />;

  const paid = escrows.data.filter((e) => e.stage !== "Pending");
  const open = paid.filter(isOpen);
  const office: Office = { canSign: !!wallet && wallet.pkh === session.pkh, licences: licences.data, jobs: jobs.data, paid };
  const waiting = jobs.data.filter((j) => j.status === "Pending").length;
  const count: Record<Tab, number | null> = {
    jobs: waiting,
    licences: licences.data.length,
    escrows: open.length,
    midnight: paid.filter((e) => e.commitment && !e.midnight_tx).length,
    activity: null,
  };

  return (
    <>
      <PageHead
        title="SLBFE officer desk"
        figures={[
          { n: waiting, text: waiting === 1 ? "job to decide" : "jobs to decide", hot: waiting > 0 },
          { n: open.length, text: open.length === 1 ? "open payment" : "open payments" },
          { n: `${ada(open.reduce((sum, e) => sum + lockedIn(e), 0))} ADA`, text: "locked right now" },
          { n: licences.data.filter((l) => l.status === "Suspended").length, text: "suspended" },
        ]}
      />
      <div className="border-b border-line bg-white">
        <div role="tablist" aria-label="Desk" className="wrap flex gap-x-7 overflow-x-auto">
          {TABS.map(([x, text, Icon]) => (
            <button
              key={x}
              role="tab"
              aria-selected={tab === x}
              onClick={() => setParams({ tab: x }, { replace: true })}
              className={`inline-flex min-h-13 shrink-0 cursor-pointer items-center gap-2.5 border-b-3 whitespace-nowrap transition-colors ${tab === x ? "border-ochre font-bold" : "border-transparent font-medium text-muted hover:text-ink"}`}
            >
              <Icon aria-hidden size={18} />
              {text}
              {count[x] !== null && <span className={`min-w-5.5 rounded-full px-1.5 py-px text-center text-[13px] font-bold ${tab === x ? "bg-pine text-white" : "bg-[#e2e7e3] text-muted"}`}>{count[x]}</span>}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" className="wrap space-y-5 py-6">
        <WalletCheck session={session} purpose="to approve and record" />
        {tab === "licences" && <Licences {...office} />}
        {tab === "jobs" && (
          <WithFeed log={log}>
            <JobApprovals {...office} />
          </WithFeed>
        )}
        {tab === "escrows" && (
          <WithFeed log={log}>
            <Escrows {...office} />
          </WithFeed>
        )}
        {tab === "midnight" && (
          <AnonymousReports contract={config.data.midnight_contract} licences={licences.data} payments={paid.filter((e) => e.commitment).map((e) => ({ ...e, licence: jobOf(office, e)?.licence_no, agency: agencyName(office, e) }))} />
        )}
        {tab === "activity" && <ActivityTab log={log} />}
      </div>
    </>
  );
}

type Office = { canSign: boolean; licences: Licence[]; jobs: Job[]; paid: Escrow[] };
const agencyOf = (o: Office, licenceNo?: string) => o.licences.find((l) => l.licence_no === licenceNo);
const jobOf = (o: Office, e: Escrow) => o.jobs.find((j) => j.id === e.job_order_id);
const agencyName = (o: Office, e: Escrow) => agencyOf(o, jobOf(o, e)?.licence_no)?.name ?? "Unknown agency";
const has = (search: string, ...texts: (string | undefined)[]) => texts.join(" ").toLowerCase().includes(search.trim().toLowerCase());

/** The latest steps that are on Cardano, next to the work. */
function WithFeed({ log, children }: { log: UseQueryResult<ActivityLog>; children: ReactNode }) {
  const acts = (log.data?.entries ?? []).filter(proofOf).slice(0, 6);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_18rem]">
      <div className="min-w-0">{children}</div>
      <section className="rounded-[10px] border border-line bg-white px-5 pt-5 pb-2">
        <h2 className="flex items-center gap-2.5 text-lg font-bold">
          <Activity aria-hidden size={19} className="text-pine" />
          On Cardano
        </h2>
        <p className="mt-1 mb-1 text-sm text-muted">These steps are on the blockchain. Nobody can delete them.</p>
        {log.error && <p className="py-3 text-sm text-danger">The activity log can't be read right now.</p>}
        {log.data && !acts.length && <p className="py-3 text-sm text-muted">Nothing yet. New steps show up here.</p>}
        <ul className="divide-y divide-line">
          {acts.map((a, i) => (
            <li key={a.n} className="flex animate-up gap-3 py-3" style={{ animationDelay: `${150 + i * 90}ms` }}>
              <ActIcon action={a.action} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-tight font-semibold">{actOf(a.action).text}</span>
                <a className="flex justify-between gap-2 text-[13px] text-muted hover:text-ink hover:underline" href={proofOf(a)!} target="_blank" rel="noreferrer">
                  <span className="truncate">{a.subject}</span>
                  <span className="whitespace-nowrap">{dateTime(a.at, "en")}</span>
                </a>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function JobApprovals(o: Office) {
  const [search, setSearch] = useState("");
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const rows = [...o.jobs]
    .sort((a, b) => Number(b.status === "Pending") - Number(a.status === "Pending"))
    .filter((j) => (!waitingOnly || j.status === "Pending") && has(search, j.job_title, j.id, j.country, j.employer, agencyOf(o, j.licence_no)?.name));
  const job = o.jobs.find((j) => j.id === reviewing && j.status === "Pending");
  return (
    <>
      <Tools search={search} onSearch={setSearch} placeholder="Search a job, agency or country" filter="Waiting only" on={waitingOnly} onFilter={setWaitingOnly} />
      <ActionTable
        label="Job orders"
        columns={["Job", "Agency", "Salary", "Highest fee", "Status"]}
        empty={o.jobs.length ? "No job order matches." : "No job orders yet. Agencies send them from their desk."}
        rows={rows.map((j) => ({
          key: j.id,
          cells: [
            <TwoLines top={`${j.job_title}, ${j.country}`} sub={`${j.id}, ${j.employer}`} />,
            agencyOf(o, j.licence_no)?.name ?? j.licence_no,
            <span className="whitespace-nowrap">{money(j.salary, j.currency)}</span>,
            <span className="whitespace-nowrap">{money(j.fee_cap, "LKR")}</span>,
            j.status === "Pending" ? (
              <button className="btn btn-primary min-h-11 px-4" onClick={() => setReviewing(j.id)}>
                <FileCheck2 aria-hidden size={18} />
                Review
              </button>
            ) : (
              <StatusPill status={j.status === "Active" ? "Approved" : j.status} />
            ),
          ],
        }))}
      />
      {job && <Review job={job} agency={agencyOf(o, job.licence_no)} canSign={o.canSign} onClose={() => setReviewing(null)} />}
    </>
  );
}

const REASONS = ["The employer could not be confirmed.", "The salary is below the minimum for this country.", "The fee is too high for this country.", "Important papers are missing."];

/** Everything needed for the decision on one page: the job, what we know about the agency, then yes or no. */
function Review({ job, agency, canSign, onClose }: { job: Job; agency?: Licence; canSign: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const queries = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  useEffect(() => void dialog.current?.showModal(), []);
  const score = useQuery({ queryKey: ["score", job.licence_no], queryFn: () => get<{ complaints: number; job_orders: number; departed: number; refunds: number }>(`/agencies/${encodeURIComponent(job.licence_no)}/score`) });
  const reject = useMutation({
    mutationFn: () => api<Job>("POST", `/job-orders/${encodeURIComponent(job.id)}/reject`, { reason: reason.trim() }),
    onSuccess: async () => {
      dialog.current?.close();
      await queries.invalidateQueries();
    },
  });
  const active = agency?.status === "Active";
  const known: Row[] = [
    { label: "Licence", value: active ? `Active until ${agency?.expires_at ? date(agency.expires_at, "en") : "?"}` : (agency?.status ?? "Not found"), tone: active ? "good" : "bad" },
    ...(score.data
      ? ([
          { label: "Verified complaints", value: score.data.complaints, tone: score.data.complaints ? "bad" : undefined },
          { label: "Workers who left with JobSafe", value: score.data.departed },
          { label: "Fees taken back by workers", value: score.data.refunds },
        ] as Row[])
      : []),
  ];
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="review" className="m-auto max-h-[92dvh] w-[min(94vw,46rem)] overflow-y-auto rounded-xl text-ink shadow-[0_26px_64px_rgb(4_20_14/0.42)]">
      <header className="flex items-start justify-between gap-4 bg-pine px-5 py-5 text-white sm:px-7">
        <div className="min-w-0">
          <h2 id="review" className="text-2xl leading-tight font-bold tracking-tight">
            {job.job_title}, {job.country}
          </h2>
          <p className="mt-1 text-mist">{job.id}</p>
        </div>
        <button onClick={() => dialog.current?.close()} aria-label="Close" className="-mt-1 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-white/10">
          <X aria-hidden size={21} />
        </button>
      </header>
      <div className="space-y-5 p-5 sm:p-7">
        <div className="grid gap-x-9 gap-y-5 sm:grid-cols-2">
          <section>
            <h3 className="border-b-2 border-pine pb-2 text-lg font-bold">What will be signed</h3>
            <Rows
              rows={[
                { label: "Employer", value: job.employer },
                { label: "Salary per month", value: money(job.salary, job.currency) },
                { label: "Highest fee", value: money(job.fee_cap, "LKR") },
              ]}
            />
          </section>
          <section>
            <h3 className="border-b-2 border-pine pb-2 text-lg font-bold">{agency?.name ?? job.licence_no}</h3>
            <Rows rows={known} />
          </section>
        </div>
        {!active && <Alert kind="bad">This agency's licence is not active, so the job can't be approved.</Alert>}
        {!rejecting ? (
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <ActionButton icon={ShieldCheck} label="Approve and sign" disabled={!canSign || !active} make={() => ({ path: `/job-orders/${job.id}/approve`, report: { kind: "job", id: job.id } })} />
            <button className="btn btn-danger" onClick={() => setRejecting(true)}>
              <X aria-hidden size={18} />
              Reject with a reason
            </button>
          </div>
        ) : (
          <form
            className="animate-up space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              reject.mutate();
            }}
          >
            <label htmlFor="reason" className="block font-semibold">
              Why is it rejected? The agency sees this.
            </label>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((x) => (
                <button key={x} type="button" aria-pressed={reason === x} onClick={() => setReason(x)} className={`min-h-11 cursor-pointer rounded-lg border px-3 py-1.5 text-left text-sm font-medium ${reason === x ? "border-pine bg-leaf-soft" : "border-edge hover:border-pine"}`}>
                  {x}
                </button>
              ))}
            </div>
            <textarea id="reason" required minLength={5} maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="field" />
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-danger" disabled={reject.isPending || reason.trim().length < 5}>
                {reject.isPending ? "Saving…" : "Reject this job"}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setRejecting(false)}>
                Back
              </button>
            </div>
            {reject.error && <Alert kind="bad">{reject.error.message === "offline" ? "Can't reach the server. Try again." : reject.error.message}</Alert>}
          </form>
        )}
      </div>
    </dialog>
  );
}

const Tools = (p: { search: string; onSearch: (v: string) => void; placeholder: string; filter: string; on: boolean; onFilter: (v: boolean) => void }) => (
  <div className="mb-3.5 flex flex-wrap gap-2.5">
    <SearchBox value={p.search} onChange={p.onSearch} placeholder={p.placeholder} />
    <button aria-pressed={p.on} onClick={() => p.onFilter(!p.on)} className={`btn ${p.on ? "btn-primary" : "btn-quiet"}`}>
      <Filter aria-hidden size={18} />
      {p.filter}
    </button>
  </div>
);

function Escrows(o: Office) {
  const [search, setSearch] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const rows = [...o.paid]
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || firstAt(b) - firstAt(a))
    .filter((e) => (!openOnly || isOpen(e)) && has(search, e.id, jobOf(o, e)?.job_title, jobOf(o, e)?.country, agencyName(o, e)));
  return (
    <>
      <Tools search={search} onSearch={setSearch} placeholder="Search a payment, job or agency" filter="Open only" on={openOnly} onFilter={setOpenOnly} />
      <ActionTable
        label="Fee payments"
        columns={["Payment", "Job", "Status", "Next step"]}
        empty={o.paid.length ? "No payment matches." : "No worker has paid a fee yet."}
        rows={rows.map((e) => ({
          key: e.id,
          cells: [
            <TwoLines top={<span className="whitespace-nowrap">{e.id}</span>} sub={firstAt(e) ? date(firstAt(e), "en") : ""} />,
            <TwoLines top={`${jobOf(o, e)?.job_title ?? e.job_order_id}, ${jobOf(o, e)?.country ?? ""}`} sub={`${agencyName(o, e)}, ${ada(e.fee)} ADA`} />,
            <>
              <StatusPill status={e.stage} />
              {isOpen(e) && <span className="mt-1.5 block text-[13px] leading-tight text-muted">Worker can withdraw from {date(e.deadline, "en")}</span>}
            </>,
            isOpen(e) ? <EscrowActions escrow={e} enabled={o.canSign} /> : <span className="text-muted">Closed</span>,
          ],
        }))}
      />
    </>
  );
}

function EscrowActions({ escrow, enabled }: { escrow: Escrow; enabled: boolean }) {
  const [splitting, setSplitting] = useState(false);
  const [share, setShare] = useState(50);
  const visa = escrow.stage === "Funded";
  const left = lockedIn(escrow);
  const toWorker = Math.round((left * share) / 100);
  return (
    <div className="md:min-w-57">
      <ActionButton
        key={escrow.stage}
        icon={visa ? Stamp : PlaneTakeoff}
        label={visa ? "Record visa issued" : "Record departure"}
        disabled={!enabled}
        make={() => ({
          path: `/escrows/${escrow.id}/${visa ? "build-visa" : "build-departure"}`,
          report: { kind: "escrow", id: escrow.id, action: visa ? "visa" : "departure" },
        })}
      />
      <button className="act text-sm" aria-expanded={splitting} onClick={() => setSplitting(!splitting)}>
        <Scale aria-hidden size={15} />
        Settle a dispute
      </button>
      {splitting && (
        <div className="animate-up space-y-2.5 rounded-lg border border-line bg-fog p-3 text-left text-sm">
          <label className="block">
            Worker gets {share}% ({ada(toWorker)} ADA), agency gets {100 - share}% ({ada(left - toWorker)} ADA)
            <input type="range" min="0" max="100" step="10" value={share} onChange={(e) => setShare(Number(e.target.value))} className="mt-2 w-full accent-pine" />
          </label>
          <ActionButton
            kind="danger"
            icon={Scale}
            label="Settle and close"
            disabled={!enabled}
            make={() => ({ path: `/escrows/${escrow.id}/build-resolve`, body: { to_worker: toWorker }, report: { kind: "escrow", id: escrow.id, action: "resolve" } })}
          />
        </div>
      )}
    </div>
  );
}

function Licences(o: Office) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_21rem]">
      <ActionTable
        label="Licences"
        columns={["Agency", "Valid until", "Status", "Action"]}
        empty="No licences yet. Issue the first one with the form."
        rows={o.licences.map((l) => {
          const active = l.status === "Active";
          const status = active ? "Suspended" : "Active";
          return {
            key: l.licence_no,
            cells: [
              <TwoLines top={l.name} sub={l.licence_no} />,
              l.expires_at ? <span className="whitespace-nowrap">{date(l.expires_at, "en")}</span> : "",
              <StatusPill status={l.status} text={l.status === "Pending" ? "Not signed yet" : undefined} />,
              (active || l.status === "Suspended") && (
                <ActionButton
                  key={l.status}
                  className="min-w-44"
                  kind={active ? "danger" : "quiet"}
                  icon={active ? Ban : CircleCheck}
                  label={active ? "Suspend agency" : "Lift suspension"}
                  disabled={!o.canSign}
                  make={() => ({ method: "PATCH", path: `/licences/${l.licence_no}/status`, body: { status }, report: { kind: "licence_status", id: l.licence_no, status } })}
                />
              ),
            ],
          };
        })}
      />
      <IssueLicence enabled={o.canSign} />
    </div>
  );
}

function IssueLicence({ enabled }: { enabled: boolean }) {
  const [f, setF] = useState({ licence_no: "", name: "", address: "" });
  const field = (name: keyof typeof f, label: string, example: string) => (
    <label className="block">
      <span className="text-[15px] font-semibold">{label}</span>
      <input className="field mt-1.5" value={f[name]} placeholder={example} onChange={(e) => setF({ ...f, [name]: e.target.value })} />
    </label>
  );
  const body = { licence_no: f.licence_no.trim(), name: f.name.trim(), address: f.address.trim() };
  const ready = /^[A-Za-z0-9._-]{3,32}$/.test(body.licence_no) && body.name.length > 1 && body.address.startsWith("addr_test");
  return (
    <section className="card space-y-3.5">
      <h2 className="text-xl font-bold tracking-tight">Issue a licence</h2>
      {field("licence_no", "Licence number", "JS-LIC-1003")}
      {field("name", "Agency name", "Ocean Star Agency (Pvt) Ltd")}
      {field("address", "Agency's payout address", "addr_test1…")}
      <p className="text-sm text-muted">Valid for one year from today. The agency signs in with the wallet of this address.</p>
      <ActionButton key={body.licence_no} icon={ShieldCheck} label="Issue licence" disabled={!enabled || !ready} make={() => ({ path: "/licences", body, report: { kind: "licence", id: body.licence_no } })} />
    </section>
  );
}

const WHO = { slbfe: "SLBFE officer", agency: "Agency", worker: "Worker" };

/** A file for the auditor, with the fingerprint of every line. */
function saveCsv(log: ActivityLog) {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const cell = (v: unknown) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`;
  const lines = log.entries.map((a) => [a.n, new Date(a.at).toISOString(), WHO[a.actor_role], a.actor_pkh, actOf(a.action).text, a.subject, a.agency, a.note, a.tx_hash, a.hash].map(cell).join(","));
  const url = URL.createObjectURL(new Blob(["﻿" + ["No,Time (UTC),Who,Wallet key,What,Record,Agency,Note,Transaction,Fingerprint", ...lines].join("\r\n")], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: "jobsafe-activity.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ActivityTab({ log }: { log: UseQueryResult<ActivityLog> }) {
  const [search, setSearch] = useState("");
  if (log.isPending) return <Loading text="Loading…" />;
  if (!log.data) return <ErrorState onRetry={log.refetch} />;
  const { entries, broken_at, total } = log.data;
  const rows = entries.filter((a) => has(search, actOf(a.action).text, a.subject, a.agency ?? "", a.note ?? "", WHO[a.actor_role]));
  return (
    <div className="space-y-3.5">
      <div className={`note items-center ${broken_at ? "bg-danger-soft text-danger" : "bg-leaf-soft"}`}>
        {broken_at ? <ShieldAlert aria-hidden size={30} strokeWidth={1.7} className="shrink-0" /> : <ShieldCheck aria-hidden size={30} strokeWidth={1.7} className="draw shrink-0 text-leaf" />}
        <p>
          <b className="block text-lg leading-tight">{broken_at ? `Line ${broken_at} was changed or removed` : "The log is complete and unchanged"}</b>
          <span className={broken_at ? "" : "text-muted"}>Each line is tied to the line before it, so nobody can change or remove one without it showing here.</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={search} onChange={setSearch} placeholder="Search a person, record or step" />
        <button className="btn btn-quiet" onClick={() => saveCsv(log.data)}>
          <Download aria-hidden size={18} />
          Save as CSV
        </button>
      </div>
      <ActionTable
        label="Activity log"
        columns={["When", "What", "Record", "Who", "Proof"]}
        empty={entries.length ? "Nothing matches." : "Nothing has happened yet."}
        rows={rows.map((a) => ({
          key: String(a.n),
          cells: [
            <TwoLines top={<span className="whitespace-nowrap">{dateTime(a.at, "en")}</span>} sub={`Line ${a.n}`} />,
            <span className="flex items-center gap-3 max-md:justify-end">
              <ActIcon action={a.action} />
              <span className="min-w-0 text-left">
                <span className="block leading-snug font-semibold">{actOf(a.action).text}</span>
                {a.note && <span className="block text-sm text-muted">{a.note}</span>}
              </span>
            </span>,
            <TwoLines top={a.subject} sub={a.agency ?? ""} />,
            <TwoLines top={WHO[a.actor_role]} sub={a.actor_pkh ? short(a.actor_pkh, 6, 4) : ""} />,
            <Proof act={a} />,
          ],
        }))}
      />
      {total > entries.length && <p className="text-sm text-muted">Showing the last {entries.length} of {total} lines.</p>}
    </div>
  );
}
