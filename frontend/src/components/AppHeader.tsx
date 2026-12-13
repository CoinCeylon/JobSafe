import { LogIn, LogOut, ShieldCheck, Wallet as WalletIcon } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { short } from "../lib/format";
import { LANGS, useLang } from "../lib/i18n";
import { deskOf, useSession, useSignIn } from "../lib/session";
import { useWallet } from "../lib/wallet";
import { WalletPicker } from "./WalletPicker";

export function LanguageSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t("nav.language")} className="flex gap-0.5 rounded-lg border border-white/25 p-[3px]">
      {LANGS.map((l) => (
        <button
          key={l.code}
          lang={l.code}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
          className={`h-9 min-w-11 cursor-pointer rounded-[5px] px-2 text-sm leading-none font-semibold transition-colors ${lang === l.code ? "bg-white text-pine" : "text-mist hover:bg-white/10"}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

const LINKS = [
  ["/", "nav.check"],
  ["/worker", "nav.my_payments"],
  ["/agency", "nav.agency"],
  ["/slbfe", "nav.slbfe"],
] as const;

export function AppHeader() {
  const { t } = useLang();
  const { pathname } = useLocation();
  const worker = pathname.startsWith("/worker");
  // On a phone, a person checking a job sees only the name and the language.
  const staff = /^\/(agency|slbfe|sign-in)/.test(pathname);
  return (
    <header className="no-print relative z-10 -mb-px bg-pine text-white">
      <div className="wrap flex flex-wrap items-center gap-x-7 gap-y-2 py-3">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 text-xl font-bold tracking-tight max-lg:mr-auto">
          <ShieldCheck aria-hidden size={26} strokeWidth={2} className="text-ochre" />
          JobSafe
        </Link>
        <nav aria-label="Main" className="hidden grow gap-x-6 lg:flex">
          {LINKS.map(([to, key]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `border-b-2 py-2.5 text-[15px] transition-colors ${isActive || (to === "/" && pathname.startsWith("/verify")) ? "border-ochre font-semibold text-white" : "border-transparent font-medium text-mist hover:text-white"}`
              }
            >
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <LanguageSwitch />
        <div className={worker || staff ? "max-sm:w-full" : "max-lg:hidden"}>{worker ? <WalletButton /> : <AccountButton />}</div>
      </div>
    </header>
  );
}

const box = "inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-white/30 px-3.5 text-left text-sm leading-tight font-semibold hover:bg-white/10 max-sm:w-full max-sm:justify-center";

function WalletButton() {
  const { t } = useLang();
  const { wallet, disconnect } = useWallet();
  const [picking, setPicking] = useState(false);
  return (
    <>
      <button onClick={wallet ? disconnect : () => setPicking(true)} title={wallet ? t("nav.disconnect") : undefined} className={box}>
        <WalletIcon aria-hidden size={17} className="shrink-0 text-ochre" />
        {wallet ? short(wallet.address, 10, 4) : t("nav.connect")}
      </button>
      {picking && <WalletPicker onClose={() => setPicking(false)} />}
    </>
  );
}

function AccountButton() {
  const { t } = useLang();
  const { session } = useSession();
  const { signOut } = useSignIn();
  const { pathname } = useLocation();
  if (!session)
    // The sign-in page and the closed desks already show the sign-in form.
    return /^\/(sign-in|slbfe|agency$)/.test(pathname) ? null : (
      <Link to="/sign-in" className={box}>
        <LogIn aria-hidden size={17} className="shrink-0 text-ochre" />
        {t("nav.sign_in")}
      </Link>
    );
  return (
    <div className="flex gap-2">
      <Link to={deskOf(session)} className={`${box} min-w-0`}>
        <ShieldCheck aria-hidden size={17} className="shrink-0 text-ochre" />
        <span className="max-w-44 truncate">{session.name}</span>
      </Link>
      <button onClick={() => void signOut()} aria-label={t("nav.sign_out")} title={t("nav.sign_out")} className={`${box} !w-11 shrink-0 justify-center !px-0`}>
        <LogOut aria-hidden size={17} />
      </button>
    </div>
  );
}
