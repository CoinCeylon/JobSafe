import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, FilePlus2, Printer, Send, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ActIcon, actOf, ActionTable, Proof, TwoLines } from "../components/office";
import { Alert, ErrorState, Loading, PageHead, Spinner, StatusPill } from "../components/ui";
import { api, get, type ActivityLog, type Escrow, type Job, type Licence } from "../lib/api";
import { ada, date, dateTime, money } from "../lib/format";
import type { Session } from "../lib/session";
import { PosterSheet } from "./Poster";
import { Desk } from "./SignIn";

export default function Agency() {
  return <Desk role="agency">{(session) => <AgencyDesk session={session} />}</Desk>;
}

/** What the contract has already paid the agency: the visa share, then the rest. A settled dispute is shown as "see receipt". */
const receivedOf = (e: Escrow) => (e.stage === "Departed" ? Number(e.fee) : e.tx_hashes.some((x) => x.action === "visa") ? (Number(e.fee) * e.visa_share_bps) / 10_000 : 0);

function AgencyDesk({ session }: { session: Session }) {
  const mine = session.licence_no!;
  const [sending, setSending] = useState(false);
  const licences = useQuery({ queryKey: ["licences"], queryFn: () => get<Licence[]>("/licences") });
  const jobs = useQuery({ queryKey: ["jobs", mine], queryFn: () => get<Job[]>(`/job-orders?licence_no=${encodeURIComponent(mine)}`) });
  const escrows = useQuery({ queryKey: ["escrows"], queryFn: () => get<Escrow[]>("/escrows") });
  const log = useQuery({ queryKey: ["activity"], queryFn: () => get<ActivityLog>("/activity") });
  const all = [licences, jobs, escrows];
  if (all.some((q) => q.isPending)) return <Loading text="Loading…" />;
  if (!licences.data || !jobs.data || !escrows.data) return <ErrorState onRetry={() => all.forEach((q) => void q.refetch())} />;

  const licence = licences.data.find((l) => l.licence_no === mine);
  const active = licence?.status === "Active";
  const paid = escrows.data.filter((e) => e.stage !== "Pending");
  const approved = jobs.data.filter((j) => j.status === "Active");
  const order = { Pending: 0, Rejected: 1 } as Record<string, number>;
  return (
    <>
      <PageHead
        title={session.name}
        sub={`Licence ${mine}`}
        figures={[
          { n: approved.length, text: "approved jobs" },
          { n: jobs.data.filter((j) => j.status === "Pending").length, text: "waiting for SLBFE", hot: true },
          { n: `${ada(paid.reduce((sum, e) => sum + receivedOf(e), 0))} ADA`, text: "paid to you" },
        ]}
      />
      <div className="wrap space-y-6 py-6">
        {session.demo && <Alert kind="warn">Sample data on this server. Nothing is on the blockchain.</Alert>}
        {active ? (
          <div className="note bg-leaf-soft">
            <BadgeCheck aria-hidden size={22} className="mt-0.5 shrink-0 text-leaf" />
            <p>Your licence is valid{licence.expires_at ? ` until ${date(licence.expires_at, "en")}` : ""}. Scammers can copy your name, but not SLBFE's approval.</p>
          </div>
        ) : (
          <Alert kind="bad">Your licence is {(licence?.status ?? "not found").toLowerCase()}. SLBFE can't approve new jobs for you, and job seekers see a warning.</Alert>
        )}
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_23rem]">
          <div className="min-w-0 space-y-7">
            <section>
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[1.4rem] font-bold tracking-tight">Job orders</h2>
                <button className={`btn ${sending ? "btn-quiet" : "btn-primary"}`} aria-expanded={sending} onClick={() => setSending(!sending)}>
                  {sending ? <X aria-hidden size={18} /> : <FilePlus2 aria-hidden size={18} />}
                  {sending ? "Close the form" : "New job order"}
                </button>
              </div>
              {sending && <JobOrderForm />}
              <ActionTable
                label="Job orders"
                columns={["Job", "Country", "Salary", "Status", "Poster"]}
                empty="No job orders yet. Send the first one to SLBFE."
                rows={[...jobs.data]
                  .sort((a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2))
                  .map((j) => ({
                    key: j.id,
                    cells: [
                      <TwoLines
                        top={j.job_title}
                        sub={
                          <Link className="hover:underline" to={`/verify/${j.id}`}>
                            {j.id}
                          </Link>
                        }
                      />,
                      j.country,
                      <span className="whitespace-nowrap">{money(j.salary, j.currency)}</span>,
                      <>
                        <StatusPill status={j.status === "Active" ? "Approved" : j.status} />
                        {j.review_note && <span className="mt-1.5 block max-w-64 text-sm text-muted">{j.review_note}</span>}
                      </>,
                      j.status === "Active" ? (
                        <Link className="btn btn-quiet min-h-11 px-4" to={`/agency/poster/${j.id}`}>
                          <Printer aria-hidden size={17} />
                          Print
                        </Link>
                      ) : (
                        <span className="text-muted">{j.status === "Pending" ? "After approval" : ""}</span>
                      ),
                    ],
                  }))}
              />
            </section>
            <section>
              <h2 className="mb-3.5 text-[1.4rem] font-bold tracking-tight">Fees held for you</h2>
              <ActionTable
                label="Fees"
                columns={["Payment", "Status", "Paid to you", "Worker can withdraw from"]}
                empty="No worker has paid a fee yet."
                rows={paid.map((e) => ({
                  key: e.id,
                  cells: [
                    <TwoLines top={e.id} sub={e.job_order_id} />,
                    <StatusPill status={e.stage} />,
                    e.stage === "Resolved" ? "Settled by SLBFE" : `${ada(receivedOf(e))} of ${ada(e.fee)} ADA`,
                    e.stage === "Funded" || e.stage === "VisaIssued" ? date(e.deadline, "en") : <span className="text-muted">Closed</span>,
                  ],
                }))}
              />
            </section>
          </div>
          <div className="min-w-0 space-y-6">
            {approved[0] && (
              <section>
                <h2 className="mb-3.5 text-[1.4rem] font-bold tracking-tight">Your QR poster</h2>
                <PosterSheet jobId={approved[0].id} small />
              </section>
            )}
            {!!log.data?.entries.length && (
              <section className="rounded-[10px] border border-line bg-white px-5 pt-5 pb-2">
                <h2 className="text-lg font-bold">What happened</h2>
                <ul className="divide-y divide-line">
                  {log.data.entries.slice(0, 8).map((a) => (
                    <li key={a.n} className="flex gap-3 py-3">
                      <ActIcon action={a.action} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] leading-tight font-semibold">{actOf(a.action).text}</span>
                        <span className="flex flex-wrap items-center justify-between gap-x-2 text-[13px] text-muted">
                          {a.subject}, {dateTime(a.at, "en")}
                          <Proof act={a} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

const FIELDS = [
  ["job_title", "Job title", "Hotel Room Attendant", 120],
  ["employer", "Employer and city", "Pearl Bay Hotel, Doha", 120],
  ["country", "Country", "Qatar", 60],
] as const;

function JobOrderForm() {
  const queries = useQueryClient();
  const send = useMutation({
    mutationFn: (body: object) => api<Job>("POST", "/job-orders", body),
    onSuccess: () => queries.invalidateQueries({ predicate: (q) => q.queryKey[0] === "jobs" || q.queryKey[0] === "activity" }),
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    send.mutate({ ...f, salary: Number(f.salary), fee_cap: Number(f.fee_cap) }, { onSuccess: () => form.reset() });
  };
  const label = "block text-[15px] font-semibold";
  return (
    <form onSubmit={submit} className="card mb-4 grid animate-up gap-4 sm:grid-cols-2">
      {FIELDS.map(([name, text, example, max]) => (
        <label key={name} className={label}>
          {text}
          <input name={name} required minLength={2} maxLength={max} placeholder={example} className="field mt-1.5" />
        </label>
      ))}
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <label className={label}>
          Salary per month
          <input name="salary" type="number" required min="1" step="any" placeholder="1800" className="field mt-1.5" />
        </label>
        <label className={label}>
          Currency
          <input name="currency" required pattern="[A-Za-z]{3}" title="Three letters, e.g. QAR" placeholder="QAR" className="field mt-1.5 uppercase" />
        </label>
      </div>
      <label className={label}>
        Highest fee you will charge (LKR)
        <input name="fee_cap" type="number" required min="0" step="any" placeholder="150000" className="field mt-1.5" />
      </label>
      <button className="btn btn-primary self-end" disabled={send.isPending}>
        {send.isPending ? <Spinner /> : <Send aria-hidden size={18} />}
        {send.isPending ? "Sending…" : "Send to SLBFE"}
      </button>
      {send.isSuccess && (
        <Alert kind="good" className="sm:col-span-2">
          Sent as {send.data.id}. The QR poster is ready once SLBFE approves it.
        </Alert>
      )}
      {send.error && (
        <Alert kind="bad" className="sm:col-span-2">
          {send.error.message === "offline" ? "Can't reach the server. Try again." : send.error.message}
        </Alert>
      )}
    </form>
  );
}
