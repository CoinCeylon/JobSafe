import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { ActionButton } from "../components/ActionButton";
import { ActionTable, ConnectBar, Notice } from "../components/office";
import { ErrorState, Loading, StatusPill } from "../components/ui";
import { get, type Config, type Escrow, type Job, type Licence } from "../lib/api";
import { ada, date, dateTime, money } from "../lib/format";
import { useWallet } from "../lib/wallet";

const TABS = ["licences", "jobs", "escrows", "midnight"] as const;
type Tab = (typeof TABS)[number];
const isOpen = (e: Escrow) => e.stage === "Funded" || e.stage === "VisaIssued";

export default function Slbfe() {
  const { wallet } = useWallet();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((x) => x === params.get("tab")) ?? "jobs";
  const config = useQuery({ queryKey: ["config"], queryFn: () => get<Config>("/config") });
  const licences = useQuery({ queryKey: ["licences"], queryFn: () => get<Licence[]>("/licences") });
  const jobs = useQuery({ queryKey: ["jobs"], queryFn: () => get<Job[]>("/job-orders") });
  const escrows = useQuery({ queryKey: ["escrows"], queryFn: () => get<Escrow[]>("/escrows") });
  const all = [config, licences, jobs, escrows];
  if (all.some((q) => q.isPending)) return <Loading text="Loading…" />;
  if (!config.data || !licences.data || !jobs.data || !escrows.data) return <ErrorState onRetry={() => all.forEach((q) => void q.refetch())} />;

  const paid = escrows.data.filter((e) => e.stage !== "Pending");
  const office = { isSlbfe: !!wallet && wallet.pkh === config.data.slbfe_pkh, licences: licences.data, jobs: jobs.data, paid };
  const label: Record<Tab, string> = {
    licences: "Licences",
    jobs: `Job approvals (${jobs.data.filter((j) => j.status === "Pending").length})`,
    escrows: `Fee payments (${paid.filter(isOpen).length})`,
    midnight: `Anonymous reports (${paid.filter((e) => e.commitment && !e.midnight_tx).length})`,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <h1 className="text-2xl font-bold">SLBFE officer desk</h1>
      {!wallet && <ConnectBar>Connect the SLBFE wallet to approve and record.</ConnectBar>}
      {wallet && !office.isSlbfe && (
        <Notice>This is not the SLBFE wallet, so the buttons are off. The contract would refuse its signature. In Lace, switch to the SLBFE wallet, then reconnect.</Notice>
      )}
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((x) => (
          <button
            key={x}
            role="tab"
            aria-selected={tab === x}
            onClick={() => setParams({ tab: x }, { replace: true })}
            className={`min-h-11 cursor-pointer border-b-3 px-4 font-semibold whitespace-nowrap ${tab === x ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}
          >
            {label[x]}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "licences" && <Licences {...office} />}
        {tab === "jobs" && <JobApprovals {...office} />}
        {tab === "escrows" && <Escrows {...office} />}
        {tab === "midnight" && <AnonymousReports {...office} ready={!!config.data.midnight_contract} />}
      </div>
    </div>
  );
}

type Office = { isSlbfe: boolean; licences: Licence[]; jobs: Job[]; paid: Escrow[] };
const agencyOf = (o: Office, licenceNo?: string) => o.licences.find((l) => l.licence_no === licenceNo);
const jobOf = (o: Office, e: Escrow) => o.jobs.find((j) => j.id === e.job_order_id);
const agencyName = (o: Office, e: Escrow) => agencyOf(o, jobOf(o, e)?.licence_no)?.name ?? "–";
const TwoLines = ({ top, sub }: { top: string; sub: string }) => (
  <>
    <span className="block min-w-28 font-semibold">{top}</span>
    <span className="text-sm text-muted">{sub}</span>
  </>
);

function JobApprovals(o: Office) {
  const pendingFirst = [...o.jobs].sort((a, b) => Number(b.status === "Pending") - Number(a.status === "Pending"));
  return (
    <ActionTable
      columns={["Job", "Agency", "Country", "Salary", "Highest fee", "Status", "Action"]}
      empty="No job orders yet. Agencies send them from their desk."
      rows={pendingFirst.map((j) => ({
        key: j.id,
        cells: [
          <TwoLines top={j.job_title} sub={`${j.id} · ${j.employer}`} />,
          agencyOf(o, j.licence_no)?.name ?? j.licence_no,
          j.country,
          money(j.salary, j.currency),
          money(j.fee_cap, "LKR"),
          <StatusPill status={j.status} />,
          j.status !== "Pending" ? (
            "–"
          ) : agencyOf(o, j.licence_no)?.status !== "Active" ? (
            "Licence not active"
          ) : (
            <ActionButton className="min-w-40" label="Approve job" disabled={!o.isSlbfe} make={() => ({ path: `/job-orders/${j.id}/approve`, report: { kind: "job", id: j.id } })} />
          ),
        ],
      }))}
    />
  );
}

function Escrows(o: Office) {
  const rows = [...o.paid].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)));
  return (
    <ActionTable
      columns={["Payment", "Job", "Agency", "Status", "Worker can withdraw from", "Action"]}
      empty="No worker has paid a fee yet."
      rows={rows.map((e) => ({
        key: e.id,
        cells: [
          <TwoLines top={e.id} sub={`${ada(e.fee)} ADA`} />,
          jobOf(o, e)?.job_title ?? e.job_order_id,
          agencyName(o, e),
          <StatusPill status={e.stage} />,
          isOpen(e) ? dateTime(e.deadline, "en") : "–",
          isOpen(e) ? <EscrowActions escrow={e} enabled={o.isSlbfe} /> : "–",
        ],
      }))}
    />
  );
}

function EscrowActions({ escrow, enabled }: { escrow: Escrow; enabled: boolean }) {
  const [splitting, setSplitting] = useState(false);
  const [share, setShare] = useState(50);
  const visa = escrow.stage === "Funded";
  const fee = Number(escrow.fee);
  const left = visa ? fee : fee - Math.floor((fee * escrow.visa_share_bps) / 10_000);
  const toWorker = Math.round((left * share) / 100);
  return (
    <div className="min-w-52 space-y-1">
      <ActionButton
        key={escrow.stage}
        label={visa ? "Record visa issued" : "Record departure"}
        disabled={!enabled}
        make={() => ({
          path: `/escrows/${escrow.id}/${visa ? "build-visa" : "build-departure"}`,
          report: { kind: "escrow", id: escrow.id, action: visa ? "visa" : "departure" },
        })}
      />
      <button className="link min-h-9 cursor-pointer text-sm" aria-expanded={splitting} onClick={() => setSplitting(!splitting)}>
        Settle a dispute
      </button>
      {splitting && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-left text-sm">
          <label className="block">
            Worker gets {share}% ({ada(toWorker)} ADA), agency gets {100 - share}% ({ada(left - toWorker)} ADA)
            <input type="range" min="0" max="100" step="10" value={share} onChange={(e) => setShare(Number(e.target.value))} className="mt-1 w-full accent-brand" />
          </label>
          <ActionButton
            kind="danger"
            label="Settle and close"
            disabled={!enabled}
            make={() => ({ path: `/escrows/${escrow.id}/build-resolve`, body: { to_worker: toWorker }, report: { kind: "escrow", id: escrow.id, action: "resolve" } })}
          />
        </div>
      )}
    </div>
  );
}

function AnonymousReports({ ready, ...o }: Office & { ready: boolean }) {
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-slate-700">
        A worker who paid can report the agency once without showing who they are. SLBFE switches this on for each payment. It needs the SLBFE admin key, so it runs on the office
        computer and not in the browser: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">pnpm midnight register-pending</code>
      </p>
      {!ready && <Notice>The Midnight contract is not set up on this server yet (MIDNIGHT_CONTRACT_ADDRESS is empty).</Notice>}
      <ActionTable
        columns={["Payment", "Agency", "Anonymous reports"]}
        empty="No payments to switch on yet."
        rows={o.paid
          .filter((e) => e.commitment)
          .map((e) => ({
            key: e.id,
            cells: [e.id, agencyName(o, e), e.midnight_tx ? <span className="font-semibold text-green-800">✓ On</span> : "Waiting"],
          }))}
      />
    </div>
  );
}

function Licences(o: Office) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <ActionTable
        columns={["Agency", "Valid until", "Status", "Action"]}
        empty="No licences yet. Issue the first one with the form."
        rows={o.licences.map((l) => {
          const active = l.status === "Active";
          const status = active ? "Suspended" : "Active";
          return {
            key: l.licence_no,
            cells: [
              <TwoLines top={l.name} sub={l.licence_no} />,
              l.expires_at ? date(l.expires_at, "en") : "–",
              <StatusPill status={l.status} />,
              active || l.status === "Suspended" ? (
                <ActionButton
                  key={l.status}
                  className="min-w-44"
                  kind={active ? "danger" : "quiet"}
                  label={active ? "Suspend agency" : "Lift suspension"}
                  disabled={!o.isSlbfe}
                  make={() => ({ method: "PATCH", path: `/licences/${l.licence_no}/status`, body: { status }, report: { kind: "licence_status", id: l.licence_no, status } })}
                />
              ) : (
                "–"
              ),
            ],
          };
        })}
      />
      <IssueLicence enabled={o.isSlbfe} />
    </div>
  );
}

function IssueLicence({ enabled }: { enabled: boolean }) {
  const [f, setF] = useState({ licence_no: "", name: "", address: "" });
  const field = (name: keyof typeof f, label: string, example: string) => (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input className="field mt-1" value={f[name]} placeholder={example} onChange={(e) => setF({ ...f, [name]: e.target.value })} />
    </label>
  );
  const body = { licence_no: f.licence_no.trim(), name: f.name.trim(), address: f.address.trim() };
  const ready = /^[A-Za-z0-9._-]{3,32}$/.test(body.licence_no) && body.name.length > 1 && body.address.startsWith("addr_test");
  return (
    <section className="card space-y-3">
      <h2 className="text-xl font-bold">Issue a licence</h2>
      {field("licence_no", "Licence number", "JS-LIC-1003")}
      {field("name", "Agency name", "Ocean Star Agency (Pvt) Ltd")}
      {field("address", "Agency's payout address", "addr_test1…")}
      <p className="text-sm text-muted">Valid for one year from today.</p>
      <ActionButton key={body.licence_no} label="Issue licence" disabled={!enabled || !ready} make={() => ({ path: "/licences", body, report: { kind: "licence", id: body.licence_no } })} />
    </section>
  );
}
