// Shared parts of the agency and SLBFE desks. These pages are in English: they are for staff at a computer.
import { useState, type ReactNode } from "react";
import { WalletPicker } from "./WalletPicker";

export function ConnectBar({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-soft p-4">
      <p>{children}</p>
      <button className="btn btn-primary" onClick={() => setOpen(true)}>
        Connect wallet
      </button>
      {open && <WalletPicker onClose={() => setOpen(false)} />}
    </div>
  );
}

export const Notice = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">{children}</p>;

/** Table on a laptop, stacked cards on a phone. */
export function ActionTable({ columns, rows, empty }: { columns: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full max-md:block">
        <thead className="max-md:hidden">
          <tr className="border-b border-slate-200 text-left text-sm text-muted">
            {columns.map((c) => (
              <th key={c} className="px-4 py-3 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 max-md:block">
          {rows.map((r) => (
            <tr key={r.key} className="align-top max-md:block max-md:p-4">
              {r.cells.map((cell, i) => (
                <td key={columns[i]} className="px-4 py-3 max-md:flex max-md:justify-between max-md:gap-4 max-md:px-0 max-md:py-1.5">
                  <span className="text-muted md:hidden">{columns[i]}</span>
                  <div className="max-md:text-right">{cell}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
