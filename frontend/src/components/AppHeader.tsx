import { LogIn, LogOut, ShieldCheck, Wallet as WalletIcon } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router";
import { short } from "../lib/format";
import { LANGS, useLang } from "../lib/i18n";
import { useOwnPage, useSession, useSignIn } from "../lib/session";
import { useWallet } from "../lib/wallet";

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

export function AppHeader() {
  const { t } = useLang();
  const { pathname } = useLocation();
  // Everybody sees "Check a job". The other pages show up only for the person they belong to.
  const own = useOwnPage();
  const links = [["/", "nav.check"] as const, ...(own ? [own] : [])];
  return (
    <header className="no-print relative z-10 -mb-px bg-pine text-white">
      <div className="wrap flex flex-wrap items-center gap-x-7 gap-y-2 py-3">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 text-xl font-bold tracking-tight max-lg:mr-auto">
          <ShieldCheck aria-hidden size={26} strokeWidth={2} className="text-ochre" />
          JobSafe
        </Link>
        <nav aria-label="Main" className="hidden grow gap-x-6 lg:flex">
          {links.map(([to, key]) => (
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
        {/* On a phone, "Sign in" is in the footer: most people only want to check a job. */}
        <div className={own ? "max-sm:w-full" : "empty:hidden max-lg:hidden"}>
          <Account />
        </div>
      </div>
    </header>
  );
}

const box = "inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-white/30 px-3.5 text-left text-sm leading-tight font-semibold hover:bg-white/10";

function Account() {
  const { t } = useLang();
  const { session } = useSession();
  const { wallet, disconnect } = useWallet();
  const { signOut } = useSignIn();
  const own = useOwnPage();
  const { pathname } = useLocation();
  if (!own)
    // These pages already show the sign-in form when nobody is signed in.
    return /^\/(sign-in|slbfe|agency|worker)/.test(pathname) ? null : (
      <Link to="/sign-in" className={box}>
        <LogIn aria-hidden size={17} className="shrink-0 text-ochre" />
        {t("nav.sign_in")}
      </Link>
    );
  const Icon = session ? ShieldCheck : WalletIcon;
  return (
    <div className="flex gap-2">
      <Link to={own[0]} className={`${box} min-w-0 max-sm:flex-1`}>
        <Icon aria-hidden size={17} className="shrink-0 text-ochre" />
        {/* On a phone there is no menu, so the button itself says where it goes. */}
        <span className="max-w-44 truncate max-lg:hidden">{session ? session.name : short(wallet!.address, 10, 4)}</span>
        <span className="lg:hidden">{t(own[1])}</span>
      </Link>
      <button onClick={session ? () => void signOut() : disconnect} aria-label={t("nav.sign_out")} title={t("nav.sign_out")} className={`${box} w-11 shrink-0 justify-center !px-0`}>
        <LogOut aria-hidden size={17} />
      </button>
    </div>
  );
}
