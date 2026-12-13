// SLBFE desk, tab "Anonymous reports": put the Midnight contract online once, then switch reports on for each payment.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleCheck, Copy, EyeOff, TriangleAlert, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { isAdminKey, newAdminKey, readAdminKey, readDeployed, saveAdminKey, saveDeployed } from "../lib/adminKey";
import { api, get, type Escrow, type Licence, type Report } from "../lib/api";
import { dateTime } from "../lib/format";
import { useLang, type Key } from "../lib/i18n";
import { ActionTable, TwoLines } from "./office";
import { Alert, Spinner, StatusPill } from "./ui";

type Payment = Escrow & { licence?: string; agency: string };

export function AnonymousReports({ contract, payments, licences }: { contract?: string; payments: Payment[]; licences: Licence[] }) {
  const [adminKey, setAdminKey] = useState(readAdminKey);
  return (
    <div className="space-y-4">
      <Received />
      <h2 className="pt-3 text-[1.4rem] font-bold tracking-tight">Switch reports on for a payment</h2>
      <p className="max-w-3xl text-muted">
        A worker who paid can report the agency once without showing who they are. SLBFE switches this on for each payment, and cannot see which worker sent a report. These steps use the
        Midnight account in Lace, which needs some tDUST for the fees.
      </p>
      {!contract && <Setup adminKey={adminKey} onKey={setAdminKey} />}
      {contract && !adminKey && <EnterKey onKey={setAdminKey} />}
      <ActionTable
        label="Payments"
        columns={["Payment", "Agency", "Anonymous reports"]}
        empty="No payments to switch on yet."
        rows={payments.map((e) => ({
          key: e.id,
          cells: [
            <b className="font-semibold">{e.id}</b>,
            e.agency,
            e.midnight_tx ? (
              <StatusPill status="Active" text="On" />
            ) : contract && adminKey && e.licence ? (
              <SwitchOn payment={e} licence={e.licence} contract={contract} adminKey={adminKey} />
            ) : (
              <span className="text-muted">Waiting for setup</span>
            ),
          ],
        }))}
      />
      {contract && <Compare contract={contract} licences={licences} />}
    </div>
  );
}

/** What workers wrote. Nothing here says who sent it, because the server does not know either. */
function Received() {
  const { t } = useLang();
  const { data, error } = useQuery({ queryKey: ["complaints"], queryFn: () => get<Report[]>("/complaints") });
  return (
    <section className="space-y-3.5">
      <h2 className="text-[1.4rem] font-bold tracking-tight">Reports received</h2>
      {error ? (
        <Alert kind="bad">The reports can't be read right now. Reload the page.</Alert>
      ) : (
        <ActionTable
          label="Reports received"
          columns={["Agency", "Problem", "What the worker wrote", "When"]}
          empty={data ? "No reports yet." : "Loading…"}
          rows={(data ?? []).map((x) => ({
            key: x.id,
            cells: [
              <TwoLines top={x.agency} sub={x.licence_no} />,
              <span className="font-semibold">{t(`report.category.${x.category}` as Key)}</span>,
              <span className="block max-w-prose wrap-anywhere whitespace-pre-line">{x.body}</span>,
              <span className="whitespace-nowrap">{dateTime(Date.parse(x.created_at), "en")}</span>,
            ],
          }))}
        />
      )}
    </section>
  );
}

/** The server takes the browser's word that a report is on Midnight. Here SLBFE checks that against the contract's own count. */
function Compare({ contract, licences }: { contract: string; licences: Licence[] }) {
  return (
    <section className="card max-w-3xl space-y-3">
      <h2 className="text-xl font-bold">Check the counts</h2>
      <p className="text-muted">Compare the report counts on JobSafe with the counter on Midnight, which nobody can change by hand. This is free.</p>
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
                  <li key={l.licence_no} className="flex gap-2">
                    {a === b ? <CircleCheck aria-hidden size={18} className="mt-0.5 shrink-0 text-leaf" /> : <TriangleAlert aria-hidden size={18} className="mt-0.5 shrink-0 text-danger" />}
                    <span>
                      {l.name}: {a} on JobSafe, {b} on Midnight
                      {a > b && `. ${a - b} on JobSafe did not come from a real report.`}
                      {a < b && `. ${b - a} proven report(s) sent no text to JobSafe.`}
                    </span>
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
          <p className="text-muted">Put the complaints contract on Midnight. First check that your Midnight wallet is ready.</p>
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
          <Alert kind="good" className="font-semibold">The contract is on Midnight.</Alert>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Add this line to the server's <code>.env</code> and restart the backend:
              <code className="mt-1 block rounded-lg bg-fog p-3 text-sm wrap-anywhere">MIDNIGHT_CONTRACT_ADDRESS={address}</code>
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
    <Alert kind="warn" className="max-w-3xl">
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
    </Alert>
  );
}

function SwitchOn(o: { payment: Payment; licence: string; contract: string; adminKey: string }) {
  const queries = useQueryClient();
  // If only telling the backend fails, "try again" must not pay for a second Midnight transaction.
  const sent = useRef<string | null>(null);
  return (
    <MidnightButton
      label="Switch on"
      icon={EyeOff}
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

function MidnightButton({ label, busy, kind = "primary", icon: Icon, run }: { label: string; busy: string; kind?: "primary" | "quiet"; icon?: LucideIcon; run: () => Promise<ReactNode | void> }) {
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
          <>
            {Icon && <Icon aria-hidden size={18} />}
            {label}
          </>
        )}
      </button>
      {state.step === "ok" && (
        <div role="status" className="text-sm wrap-anywhere">
          {state.text}
        </div>
      )}
      {state.step === "error" && (
        <Alert kind="bad" className="text-sm">
          {state.text}
        </Alert>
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
      {copied ? <Check aria-hidden size={17} /> : <Copy aria-hidden size={17} />}
      {copied ? "Copied" : label}
    </button>
  );
}
