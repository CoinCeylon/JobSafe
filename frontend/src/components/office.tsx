// Shared parts of the agency and SLBFE desks. These pages are in English: they are for staff at a computer.
import { Ban, Building2, CircleCheck, ExternalLink, EyeOff, FileCheck2, FilePlus2, Lock, LogIn, PlaneTakeoff, Scale, Search, Stamp, Undo2, Wallet as WalletIcon, X, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { explorerTx, type Act } from "../lib/api";
import { short } from "../lib/format";
import type { Session } from "../lib/session";
import { useWallet } from "../lib/wallet";
import { Alert } from "./ui";
import { WalletPicker } from "./WalletPicker";

/** Signed in, but is the right wallet open to sign with? Says what to do when it is not. */
export function WalletCheck({ session, purpose }: { session: Session; purpose: string }) {
  const { wallet } = useWallet();
  const [open, setOpen] = useState(false);
  if (session.demo) return <Alert kind="warn">Sample data on this server. Nothing is on the blockchain, so steps that need a wallet signature are off.</Alert>;
  if (wallet?.pkh === session.pkh) return null;
  return (
    <div className="note flex-wrap items-center justify-between bg-ochre-soft">
      <p className="flex min-w-0 flex-1 basis-72 gap-3">
        <WalletIcon aria-hidden size={21} className="mt-0.5 shrink-0 text-ochre-ink" />
        {wallet ? `The wallet that is open now is not the one you signed in with. Switch the account in your wallet, then connect again ${purpose}.` : `Your wallet is not connected. Connect it ${purpose}.`}
      </p>
      <button className="btn btn-primary" onClick={() => setOpen(true)}>
        Connect wallet
      </button>
      {open && <WalletPicker onClose={() => setOpen(false)} />}
    </div>
  );
}

export const TwoLines = ({ top, sub }: { top: ReactNode; sub: ReactNode }) => (
  <>
    <span className="block leading-snug font-semibold">{top}</span>
    <span className="block text-sm text-muted">{sub}</span>
  </>
);

/** Table on a laptop, stacked cards on a phone. */
export function ActionTable({ columns, rows, empty, label }: { columns: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string; label: string }) {
  if (!rows.length) return <p className="rounded-[10px] border border-dashed border-edge p-8 text-center text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line bg-white">
      <table aria-label={label} className="w-full max-md:block">
        <thead className="max-md:hidden">
          <tr className="border-b border-line bg-[#eef1ed] text-left text-sm text-muted">
            {columns.map((c) => (
              <th key={c} scope="col" className="px-4 py-3 font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line max-md:block">
          {rows.map((r, n) => (
            <tr key={r.key} className="animate-up transition-colors hover:bg-[#f7f9f6] max-md:block max-md:p-4" style={{ animationDelay: `${Math.min(n, 8) * 45}ms` }}>
              {r.cells.map((cell, i) => (
                <td key={columns[i]} className="px-4 py-4 max-md:flex max-md:items-start max-md:justify-between max-md:gap-4 max-md:px-0 max-md:py-1.5">
                  <span className="shrink-0 text-sm text-muted md:hidden">{columns[i]}</span>
                  <div className="min-w-0 max-md:text-right">{cell}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <div className="flex min-w-0 flex-1 basis-60 items-center gap-2.5 rounded-lg border border-edge bg-white pl-3.5 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ochre">
    <Search aria-hidden size={18} className="shrink-0 text-muted" />
    <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-12 min-w-0 flex-1 bg-transparent pr-3 outline-none placeholder:text-[#6b7871]" />
  </div>
);

export const ACTS: Record<string, { text: string; Icon: LucideIcon; bad?: boolean }> = {
  signed_in: { text: "Signed in", Icon: LogIn },
  licence_issued: { text: "Licence issued", Icon: Building2 },
  licence_suspended: { text: "Agency suspended", Icon: Ban, bad: true },
  suspension_lifted: { text: "Suspension lifted", Icon: CircleCheck },
  licence_revoked: { text: "Licence revoked", Icon: Ban, bad: true },
  job_submitted: { text: "Job order sent", Icon: FilePlus2 },
  job_approved: { text: "Job approved", Icon: FileCheck2 },
  job_rejected: { text: "Job rejected", Icon: X, bad: true },
  fee_locked: { text: "Worker locked the fee", Icon: Lock },
  visa_recorded: { text: "Visa recorded", Icon: Stamp },
  departure_recorded: { text: "Departure recorded", Icon: PlaneTakeoff },
  fee_returned: { text: "Worker took the money back", Icon: Undo2 },
  dispute_settled: { text: "Dispute settled", Icon: Scale },
  reports_on: { text: "Anonymous reports switched on", Icon: EyeOff },
};
export const actOf = (a: string) => ACTS[a] ?? { text: a, Icon: CircleCheck };

export const ActIcon = ({ action }: { action: string }) => {
  const { Icon, bad } = actOf(action);
  return (
    <span className={`grid size-8.5 shrink-0 place-items-center rounded-full ${bad ? "bg-danger-soft text-danger" : "bg-[#e9efeb] text-pine"}`}>
      <Icon aria-hidden size={17} />
    </span>
  );
};

/** Midnight transactions are not on the Cardano explorer. */
export const proofOf = (a: Pick<Act, "tx_hash" | "action">) => (a.tx_hash && a.action !== "reports_on" ? explorerTx(a.tx_hash) : null);

export const Proof = ({ act }: { act: Pick<Act, "tx_hash" | "action"> }) => {
  const href = proofOf(act);
  return href ? (
    <a className="link inline-flex min-h-8 items-center gap-1.5 text-sm whitespace-nowrap" href={href} target="_blank" rel="noreferrer">
      {short(act.tx_hash!, 6, 4)}
      <ExternalLink aria-hidden size={14} />
    </a>
  ) : null;
};
