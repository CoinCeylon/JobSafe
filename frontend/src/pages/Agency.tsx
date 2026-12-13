import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ActionTable, ConnectBar, Notice } from "../components/office";
import { ErrorState, Loading, StatusPill } from "../components/ui";
import { api, get, type Escrow, type Job, type Licence } from "../lib/api";
import { ada, date, money } from "../lib/format";
import { useWallet } from "../lib/wallet";

export default function Agency() {
  const { wallet } = useWallet();
  const licences = useQuery({ queryKey: ["licences"], queryFn: () => get<Licence[]>("/licences") });
  const [picked, setPicked] = useState("");
  if (licences.isPending) return <Loading text="Loading…" />;
  if (licences.error) return <ErrorState onRetry={licences.refetch} />;
  const mine = licences.data.find((l) => wallet && l.pkh === wallet.pkh);
  const licence = mine ?? licences.data.find((l) => l.licence_no === picked);
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold">Agency desk</h1>
        {licence && <p className="text-lg text-slate-700">{licence.name} · {licence.licence_no}</p>}
      </div>
      {!wallet && <ConnectBar>Connect your agency's payout wallet to open your own desk.</ConnectBar>}
      {!mine && (
        <label className="block max-w-md">
          <span className="font-semibold">{wallet ? "This wallet is not linked to a licence. Choose an agency:" : "Or choose an agency:"}</span>
          <select className="field mt-1" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Choose…</option>
            {licences.data.map((l) => (
              <option key={l.licence_no} value={l.licence_no}>
                {l.name} ({l.licence_no})
              </option>
            ))}
          </select>
        </label>
      )}
      {licence && (
        <>
          {licence.status !== "Active" && <Notice>This licence is {licence.status.toLowerCase()}. SLBFE can't approve new jobs for it, and job seekers see a warning.</Notice>}
          <div className="grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
            <JobOrderForm licenceNo={licence.licence_no} />
            <Jobs licenceNo={licence.licence_no} />
          </div>
        </>
      )}
    </div>
  );
}

const FIELDS = [
  ["job_title", "Job title", "Hotel Room Attendant", 120],
  ["employer", "Employer and city", "Pearl Bay Hotel, Doha", 120],
  ["country", "Country", "Qatar", 60],
] as const;

function JobOrderForm({ licenceNo }: { licenceNo: string }) {
  const queries = useQueryClient();
  const send = useMutation({
    mutationFn: (body: object) => api<Job>("POST", "/job-orders", body),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["jobs"] }),
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    send.mutate({ ...f, licence_no: licenceNo, salary: Number(f.salary), fee_cap: Number(f.fee_cap) }, { onSuccess: () => form.reset() });
  };
  return (
    <form onSubmit={submit} className="card space-y-3">
      <h2 className="text-xl font-bold">New job order</h2>
      {FIELDS.map(([name, label, example, max]) => (
        <label key={name} className="block">
          <span className="text-sm font-semibold">{label}</span>
          <input name={name} required minLength={2} maxLength={max} placeholder={example} className="field mt-1" />
        </label>
      ))}
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <label className="block">
          <span className="text-sm font-semibold">Salary per month</span>
          <input name="salary" type="number" required min="1" step="any" placeholder="1800" className="field mt-1" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Currency</span>
          <input name="currency" required pattern="[A-Za-z]{3}" title="Three letters, e.g. QAR" placeholder="QAR" className="field mt-1 uppercase" />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-semibold">Highest fee you will charge (LKR)</span>
        <input name="fee_cap" type="number" required min="0" step="any" placeholder="150000" className="field mt-1" />
      </label>
      <button className="btn btn-primary w-full" disabled={send.isPending}>
        {send.isPending ? "Sending…" : "Send to SLBFE for approval"}
      </button>
      {send.isSuccess && (
        <p role="status" className="text-sm font-semibold text-green-800">
          ✅ Sent as {send.data.id}. The QR poster is ready once SLBFE approves it.
        </p>
      )}
      {send.error && (
        <p role="alert" className="text-sm text-red-800">
          {send.error.message === "offline" ? "Can't reach the server. Try again." : send.error.message}
        </p>
      )}
    </form>
  );
}

/** What the contract has already paid the agency: the visa share, then the rest. A settled dispute is shown as "see receipt". */
function received(e: Escrow) {
  if (e.stage === "Departed") return `${ada(e.fee)} ADA`;
  if (e.stage === "Resolved") return "Settled by SLBFE";
  const visaPaid = e.tx_hashes.some((x) => x.action === "visa");
  return `${ada(visaPaid ? (Number(e.fee) * e.visa_share_bps) / 10_000 : 0)} of ${ada(e.fee)} ADA`;
}

function Jobs({ licenceNo }: { licenceNo: string }) {
  const jobs = useQuery({ queryKey: ["jobs", licenceNo], queryFn: () => get<Job[]>(`/job-orders?licence_no=${encodeURIComponent(licenceNo)}`) });
  const escrows = useQuery({ queryKey: ["escrows"], queryFn: () => get<Escrow[]>("/escrows") });
  if (jobs.isPending || escrows.isPending) return <Loading text="Loading…" />;
  if (jobs.error || escrows.error) return <ErrorState onRetry={() => void (jobs.refetch(), escrows.refetch())} />;
  const ids = new Set(jobs.data.map((j) => j.id));
  const paid = escrows.data.filter((e) => ids.has(e.job_order_id) && e.stage !== "Pending");
  return (
    <div className="min-w-0 space-y-6">
      <section>
        <h2 className="mb-2 text-xl font-bold">Job orders</h2>
        <ActionTable
          columns={["Job", "Country", "Salary", "Status", "Poster"]}
          empty="No job orders yet. Fill in the form to send the first one."
          rows={jobs.data.map((j) => ({
            key: j.id,
            cells: [
              <>
                <span className="block font-semibold">{j.job_title}</span>
                <Link className="link text-sm" to={`/verify/${j.id}`}>
                  {j.id}
                </Link>
              </>,
              j.country,
              money(j.salary, j.currency),
              <StatusPill status={j.status} />,
              j.status === "Active" ? (
                <Link className="link" to={`/agency/poster/${j.id}`}>
                  QR poster
                </Link>
              ) : (
                <span className="text-muted">After approval</span>
              ),
            ],
          }))}
        />
      </section>
      <section>
        <h2 className="mb-2 text-xl font-bold">Fees held for you</h2>
        <ActionTable
          columns={["Payment", "Job", "Status", "Paid to you", "Worker can withdraw from"]}
          empty="No worker has paid a fee yet."
          rows={paid.map((e) => ({
            key: e.id,
            cells: [
              e.id,
              e.job_order_id,
              <StatusPill status={e.stage} />,
              received(e),
              e.stage === "Funded" || e.stage === "VisaIssued" ? date(e.deadline, "en") : "–",
            ],
          }))}
        />
      </section>
    </div>
  );
}
