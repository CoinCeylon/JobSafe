import { useState } from "react";
import { Link, useLocation } from "react-router";
import { short } from "../lib/format";
import { LANGS, useLang } from "../lib/i18n";
import { useWallet } from "../lib/wallet";
import { WalletPicker } from "./WalletPicker";

export function LanguageSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t("nav.language")} className="flex rounded-xl bg-white/10 p-0.5">
      {LANGS.map((l) => (
        <button
          key={l.code}
          lang={l.code}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
          className={`min-h-10 min-w-11 cursor-pointer rounded-[10px] px-2 text-sm font-semibold ${lang === l.code ? "bg-white text-brand" : "text-white hover:bg-white/10"}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

export function AppHeader() {
  const { t } = useLang();
  const { wallet, disconnect } = useWallet();
  const [picking, setPicking] = useState(false);
  const { pathname } = useLocation();
  // A person checking a job must not be asked for a wallet first.
  const showWallet = /^\/(worker|agency|slbfe)/.test(pathname);

  return (
    <header className="no-print bg-brand text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link to="/" className="mr-auto flex items-center gap-2 text-lg font-bold">
          <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
            <path d="M16 2 4 6.5v8.6C4 22.4 9 28 16 30c7-2 12-7.6 12-14.9V6.5z" fill="#fff" />
            <path d="m10.5 16 4 4 7.5-8" fill="none" stroke="#4338ca" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          JobSafe
        </Link>
        <LanguageSwitch />
        {showWallet &&
          (wallet ? (
            <button onClick={disconnect} title={t("nav.disconnect")} className="min-h-11 cursor-pointer rounded-xl bg-white/10 px-3 text-left text-xs leading-tight hover:bg-white/20">
              <span className="block font-semibold">
                <span aria-hidden>✓ </span>
                {wallet.name} · Preprod
              </span>
              <span className="text-indigo-200">{short(wallet.address, 10, 4)}</span>
            </button>
          ) : (
            <button onClick={() => setPicking(true)} className="btn bg-white text-brand hover:bg-indigo-50">
              {t("nav.connect")}
            </button>
          ))}
      </div>
      {picking && <WalletPicker onClose={() => setPicking(false)} />}
    </header>
  );
}
