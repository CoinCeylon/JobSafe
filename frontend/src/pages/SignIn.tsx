import { Building2, Fingerprint, KeyRound, Landmark, ShieldCheck, WalletCards, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { Alert, ErrorState, Loading, Rosette } from "../components/ui";
import { WalletList } from "../components/WalletPicker";
import { ApiError } from "../lib/api";
import { deskOf, useSession, useSignIn, type Session } from "../lib/session";

const DESK = { slbfe: "SLBFE officer desk", agency: "Agency desk" };
const FACTS: [LucideIcon, string, string][] = [
  [KeyRound, "No password", "There is no password to guess, steal or share."],
  [WalletCards, "Free", "You sign a short message. No money moves and nothing is sent to the network."],
  [Fingerprint, "Every sign-in is written down", "The activity log shows which wallet signed in, and when."],
];

/** `to` is the desk the person was on their way to. */
export function SignInForm({ to }: { to?: Session["role"] }) {
  const { withWallet, asSample } = useSignIn();
  const { demo } = useSession();
  const go = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // Without a desk in mind, the wallet decides which one opens.
  const opened = (s: Session) => {
    if (s.role !== to) go(deskOf(s));
  };
  const sample = async (role: Session["role"]) => {
    setError(null);
    await asSample(role).then(opened, (e) => setError(e instanceof ApiError && e.status ? e.message : "Can't reach the server. Try again."));
  };
  return (
    <div className="wrap py-6 sm:py-12">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-xl border border-line bg-white md:grid-cols-[1fr_1.05fr]">
        <section className="relative overflow-hidden bg-pine p-6 text-white sm:p-9">
          <Rosette size={520} className="-bottom-56 -left-44 text-[#7fb39b]/20" />
          <div className="relative">
            <ShieldCheck aria-hidden size={40} strokeWidth={1.6} className="draw text-ochre" />
            <h1 className="mt-4 text-[1.9rem] leading-[1.08] font-extrabold tracking-tight sm:text-[2.4rem]">{to ? `Sign in to the ${DESK[to]}` : "Sign in"}</h1>
            <p className="mt-3 text-mist">For SLBFE officers and licensed agencies.</p>
            <ul className="mt-7 space-y-5 max-sm:hidden">
              {FACTS.map(([Icon, title, text]) => (
                <li key={title} className="flex gap-3.5">
                  <Icon aria-hidden size={22} strokeWidth={1.8} className="mt-0.5 shrink-0 text-ochre" />
                  <span>
                    <span className="block font-bold">{title}</span>
                    <span className="text-[15px] text-mist">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="p-6 sm:p-9">
          <h2 className="text-xl font-bold tracking-tight">Choose your wallet</h2>
          <p className="mt-1 mb-5 text-muted">JobSafe opens the desk that belongs to it.</p>
          <WalletList busyText="Sign the message in your wallet…" then={async (w) => opened(await withWallet(w))} />
          {demo && (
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
            Looking for a job? You don't need to sign in.{" "}
            <Link to="/" className="link">
              Check a job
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
  const { session, isPending } = useSession();
  if (isPending) return <Loading text="Loading…" />;
  return session ? <Navigate to={deskOf(session)} replace /> : <SignInForm />;
}
