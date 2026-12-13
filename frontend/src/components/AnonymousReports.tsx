// SLBFE desk, tab "Anonymous reports": put the Midnight contract online once, then switch reports on for each payment.
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { isAdminKey, newAdminKey, readAdminKey, readDeployed, saveAdminKey, saveDeployed } from "../lib/adminKey";
import { api, get, type Escrow, type Licence } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";
import { ActionTable, Notice } from "./office";
import { Spinner } from "./ui";

type Payment = Escrow & { licence?: string; agency: string };

export function AnonymousReports({ contract, payments, licences }: { contract?: string; payments: Payment[]; licences: Licence[] }) {
  const [adminKey, setAdminKey] = useState(readAdminKey);
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-slate-700">
        A worker who paid can report the agency once without showing who they are. SLBFE switches this on for each payment, and cannot see which worker sent a report. These steps use the
        Midnight account in Lace, which needs some tDUST for the fees.
      </p>
      {!contract && <Setup adminKey={adminKey} onKey={setAdminKey} />}
      {contract && !adminKey && <EnterKey onKey={setAdminKey} />}
      <ActionTable
        columns={["Payment", "Agency", "Anonymous reports"]}
        empty="No payments to switch on yet."
        rows={payments.map((e) => ({
          key: e.id,
          cells: [
            e.id,
            e.agency,
            e.midnight_tx ? (
              <span className="font-semibold text-green-800">✓ On</span>
            ) : contract && adminKey && e.licence ? (
              <SwitchOn payment={e} licence={e.licence} contract={contract} adminKey={adminKey} />
            ) : (
              "Waiting"
            ),
          ],
        }))}
      />
      {contract && <Compare contract={contract} licences={licences} />}
    </div>
  );
}

/** The server takes the browser's word that a report is on Midnight. Here SLBFE checks that against the contract's own count. */
function Compare({ contract, licences }: { contract: string; licences: Licence[] }) {
  return (
    <section className="card max-w-3xl space-y-3">
      <h2 className="text-xl font-bold">Check the counts</h2>
      <p className="text-slate-700">Compare the report counts on JobSafe with the counter on Midnight, which nobody can change by hand. This is free.</p>
      <MidnightButton
        kind="quiet"
        label="Compare with Midnight"
        busy="Reading Midnight…"
        run={async () => {
          const onMidnight = await (await import("../lib/midnight")).readCounts(contract, licences.map((l) => l.licence_no));
          const here = await Promise.all(licences.map((l) => get<{ complaints: number }>(`/agencies/${encodeURIComponent(l.licence_no)}/score`)));
          return (
            <ul className="space-y-1">
              {licences.map((l, i) => {
                const [a, b] = [here[i]!.complaints, onMidnight[i]!];
                return (
                  <li key={l.licence_no}>
                    {a === b ? "✅" : "⚠️"} {l.name}: {a} on JobSafe, {b} on Midnight
                    {a > b && `. ${a - b} on JobSafe did not come from a real report.`}
                    {a < b && `. ${b - a} proven report(s) sent no text to JobSafe.`}
                  </li>
                );
              })}
            </ul>
          );
        }}
      />
    </section>
  );
}

function Setup({ adminKey, onKey }: { adminKey: string | null; onKey: (k: string) => void }) {
  const [address, setAddress] = useState(readDeployed);
  return (
    <section className="card max-w-3xl space-y-4">
      <h2 className="text-xl font-bold">Set up once</h2>
      {!address ? (
        <>
          <p className="text-slate-700">Put the complaints contract on Midnight. First check that your Midnight wallet is ready.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <MidnightButton
              kind="quiet"
              label="Check my Midnight wallet"
              busy="Asking Lace…"
              run={async () => {
                const { dust, address } = await (await import("../lib/midnight")).checkWallet();
                return dust > 0n ? `Ready: ${address.slice(0, 22)}… has tDUST.` : `Connected, but ${address.slice(0, 22)}… has no tDUST yet. Press Generate tDUST in Lace.`;
              }}
            />
            <MidnightButton
              label="Deploy contract"
              busy="Confirm in Lace, then wait…"
              run={async () => {
                const key = adminKey ?? newAdminKey();
                onKey(key);
                const deployed = await (await import("../lib/midnight")).deployComplaints(key);
                saveDeployed(deployed);
                setAddress(deployed);
              }}
            />
          </div>
        </>
      ) : (
        <>
          <p role="status" className="font-semibold text-green-800">✅ The contract is on Midnight.</p>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Add this line to the server's <code>.env</code> and restart the backend:
              <code className="mt-1 block rounded-lg bg-slate-100 p-3 text-sm wrap-anywhere">MIDNIGHT_CONTRACT_ADDRESS={address}</code>
              <CopyButton label="Copy line" text={`MIDNIGHT_CONTRACT_ADDRESS=${address}`} />
            </li>
            {adminKey && (
              <li>
                Keep a copy of the admin key in a password manager. If this browser's data is cleared and there is no copy, the contract has to be deployed again. Never share it.
                <CopyButton label="Copy admin key" text={adminKey} />
              </li>
            )}
          </ol>
        </>
      )}
    </section>
  );
}

function EnterKey({ onKey }: { onKey: (k: string) => void }) {
  const [value, setValue] = useState("");
  const key = value.trim().toLowerCase();
  return (
    <Notice>
      <label className="block">
        The admin key is not in this browser. Open this page in the browser that deployed the contract, or paste the copy you kept.
        <input type="password" autoComplete="off" className="field mt-2 max-w-xl" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button
        className="btn btn-primary mt-3"
        disabled={!isAdminKey(key)}
        onClick={() => {
          saveAdminKey(key);
          onKey(key);
        }}
      >
        Use this key
      </button>
    </Notice>
  );
}

function SwitchOn(o: { payment: Payment; licence: string; contract: string; adminKey: string }) {
  const queries = useQueryClient();
  // If only telling the backend fails, "try again" must not pay for a second Midnight transaction.
  const sent = useRef<string | null>(null);
  return (
    <MidnightButton
      label="Switch on"
      busy="Confirm in Lace, then wait…"
      run={async () => {
        sent.current ??= await (
          await import("../lib/midnight")
        ).registerPayment({ contractAddress: o.contract, adminKey: o.adminKey, commitment: o.payment.commitment!, licenceNo: o.licence });
        await api("POST", "/tx/submitted", { kind: "midnight_register", id: o.payment.id, txHash: sent.current });
        await queries.invalidateQueries({ queryKey: ["escrows"] });
      }}
    />
  );
}

function MidnightButton({ label, busy, kind = "primary", run }: { label: string; busy: string; kind?: "primary" | "quiet"; run: () => Promise<ReactNode | void> }) {
  const { t } = useLang();
  const [state, setState] = useState<{ step: "idle" | "working" } | { step: "ok" | "error"; text: ReactNode }>({ step: "idle" });
  const go = async () => {
    setState({ step: "working" });
    try {
      const text = await run();
      setState(text ? { step: "ok", text } : { step: "idle" });
    } catch (e) {
      console.error(e);
      const code = (e as { code?: string })?.code;
      const text =
        code === "not_admin"
          ? "The contract does not accept this admin key. It belongs to another contract."
          : code === "need_wallet" || code === "wallet_locked" || code === "no_dust"
            ? t(`report.${code}` as Key)
            : `That did not work. ${String((e as Error)?.message ?? e).slice(0, 300)}`;
      setState({ step: "error", text });
    }
  };
  return (
    <div className="min-w-44 space-y-2">
      <button className={`btn btn-${kind} w-full`} disabled={state.step === "working"} onClick={go}>
        {state.step === "working" ? (
          <>
            <Spinner /> {busy}
          </>
        ) : (
          label
        )}
      </button>
      {state.step === "ok" && (
        <div role="status" className="text-sm wrap-anywhere">
          {state.text}
        </div>
      )}
      {state.step === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-left text-sm wrap-anywhere text-red-900">
          {state.text}
        </p>
      )}
    </div>
  );
}

function CopyButton({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn btn-quiet mt-2 flex"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}
