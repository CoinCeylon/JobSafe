import { Building2, Fingerprint, HardHat, IdCard, KeyRound, Landmark, ShieldCheck, WalletCards, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { Alert, ErrorState, Loading, Rosette } from "../components/ui";
import { WalletList } from "../components/WalletPicker";
import { ApiError } from "../lib/api";
import { useLang } from "../lib/i18n";
import { deskOf, useOwnPage, useSession, usedByWorker, useSignIn, type Session } from "../lib/session";

const FACTS = {
  worker: [
    [KeyRound, "sign.password"],
    [WalletCards, "sign.free"],
    [IdCard, "sign.noname"],
  ],
  staff: [
    [KeyRound, "sign.password"],
    [WalletCards, "sign.free"],
    [Fingerprint, "sign.log"],
  ],
} as const satisfies Record<string, readonly (readonly [LucideIcon, string])[]>;

/** One door for everybody. `to` is the page the person was on their way to. */
export function SignInForm({ to }: { to?: Session["role"] | "worker" }) {
  const { t } = useLang();
  const { withWallet, asSample } = useSignIn();
  const { demo } = useSession();
  const go = useNavigate();
  const [who, setWho] = useState<"worker" | "staff">(!to || to === "worker" ? "worker" : "staff");
  const [error, setError] = useState<string | null>(null);
  // Without a desk in mind, the wallet decides which one opens.
  const opened = (s: Session) => {
    if (s.role !== to) go(deskOf(s));
  };
  const sample = async (role: Session["role"]) => {
    setError(null);
    await asSample(role).then(opened, (e) => setError(e instanceof ApiError && e.status ? e.message : t("error.offline")));
  };
  const choices = [
    ["worker", HardHat, "sign.worker"],
    ["staff", Landmark, "sign.staff"],
  ] as const;
  return (
    <div className="wrap py-6 sm:py-12">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-xl border border-line bg-white md:grid-cols-[1fr_1.05fr]">
        <section className="relative overflow-hidden bg-pine p-6 text-white sm:p-9">
          <Rosette size={520} className="-bottom-56 -left-44 text-[#7fb39b]/20" />
          <div className="relative">
            <ShieldCheck aria-hidden size={40} strokeWidth={1.6} className="draw text-ochre max-sm:hidden" />
            <h1 className="text-[1.9rem] leading-[1.08] font-extrabold tracking-tight sm:mt-4 sm:text-[2.4rem]">{t(to ? `sign.title.${to}` : "sign.title")}</h1>
            <ul className="mt-7 space-y-5 max-sm:hidden">
              {FACTS[who].map(([Icon, key]) => (
                <li key={key} className="flex gap-3.5">
                  <Icon aria-hidden size={22} strokeWidth={1.8} className="mt-0.5 shrink-0 text-ochre" />
                  <span>
                    <span className="block font-bold">{t(key)}</span>
                    <span className="text-[15px] text-mist">{t(`${key}.text`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="p-6 sm:p-9">
          <h2 id="who" className="mb-3 text-xl font-bold tracking-tight">
            {t("sign.who")}
          </h2>
          <div role="group" aria-labelledby="who" className="grid grid-cols-2 gap-2.5">
            {choices.map(([x, Icon, key]) => (
              <button
                key={x}
                aria-pressed={who === x}
                onClick={() => setWho(x)}
                className={`flex min-h-22 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 px-2 py-3 text-center leading-tight font-semibold transition-colors ${who === x ? "border-pine bg-leaf-soft" : "border-line text-muted hover:border-edge"}`}
              >
                <Icon aria-hidden size={24} strokeWidth={1.8} className={who === x ? "text-pine" : ""} />
                {t(key)}
              </button>
            ))}
          </div>
          <p className="mt-5 mb-4 text-muted">{t(`sign.${who}.text`)}</p>
          {who === "worker" ? (
            <WalletList
              key="worker"
              then={() => {
                usedByWorker();
                if (to !== "worker") go("/worker");
              }}
            />
          ) : (
            <WalletList key="staff" busyText={t("sign.signing")} then={async (w) => opened(await withWallet(w))} />
          )}
          {demo && who === "staff" && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="mb-3 text-[15px] text-muted">This server runs on sample data. You can look around without a wallet.</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button className="btn btn-primary" onClick={() => sample("slbfe")}>
                  <Landmark aria-hidden size={18} />
                  SLBFE officer
                </button>
                <button className="btn btn-primary" onClick={() => sample("agency")}>
                  <Building2 aria-hidden size={18} />
                  Agency
                </button>
              </div>
              {error && (
                <Alert kind="bad" className="mt-3 text-sm">
                  {error}
                </Alert>
              )}
            </div>
          )}
          <p className="mt-7 border-t border-line pt-5 text-[15px] text-muted">
            {t("sign.only_check")}{" "}
            <Link to="/" className="link">
              {t("nav.check")}
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

/** Opens a desk only for the right role. The server checks the role again for everything it sends or does. */
export function Desk({ role, children }: { role: Session["role"]; children: (s: Session) => ReactNode }) {
  const { session, isPending, error, refetch } = useSession();
  const { signOut } = useSignIn();
  if (isPending) return <Loading text="Loading…" />;
  if (error) return <ErrorState onRetry={refetch} />;
  if (!session) return <SignInForm to={role} />;
  if (session.role !== role)
    return (
      <div className="wrap py-10">
        <section className="card mx-auto max-w-xl space-y-4">
          <h1 className="text-2xl font-bold tracking-tight">{role === "slbfe" ? "This desk is for SLBFE officers" : "This desk is for agencies"}</h1>
          <p>You are signed in as {session.name}.</p>
          <div className="flex flex-wrap gap-3">
            <Link to={deskOf(session)} className="btn btn-primary">
              Go to your desk
            </Link>
            <button className="btn btn-quiet" onClick={() => void signOut()}>
              Sign in as somebody else
            </button>
          </div>
        </section>
      </div>
    );
  return children(session);
}

export default function SignIn() {
  const { isPending } = useSession();
  const own = useOwnPage();
  if (isPending) return <Loading text="…" />;
  // A connected wallet is enough for a worker, but this may be an officer who still wants to sign in.
  return own && own[0] !== "/worker" ? <Navigate to={own[0]} replace /> : <SignInForm />;
}
