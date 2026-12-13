import { createContext, use, useEffect, useState, type ReactNode } from "react";
import en from "../i18n/en.json";
import si from "../i18n/si.json";
import ta from "../i18n/ta.json";

export type Key = keyof typeof en;
export type Lang = "en" | "si" | "ta";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "si", label: "සිං" },
  { code: "ta", label: "தமிழ்" },
];
const TEXT: Record<Lang, Record<string, string>> = { en, si, ta };

type Vars = Record<string, string | number>;
export type T = (key: Key, vars?: Vars) => string;

export const translate = (lang: Lang, key: string, vars: Vars = {}) =>
  (TEXT[lang][key] ?? TEXT.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);

/** ?lang=si in a link wins, then the last choice, then the phone's language. */
function firstLang(): Lang {
  const options = [new URLSearchParams(location.search).get("lang"), localStorage.getItem("jobsafe.lang"), navigator.language.slice(0, 2)];
  return options.find(isLang) ?? "en";
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(firstLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("jobsafe.lang", lang);
  }, [lang]);
  return <Ctx value={{ lang, setLang }}>{children}</Ctx>;
}

export function useLang() {
  const { lang, setLang } = use(Ctx);
  const t: T = (key, vars) => translate(lang, key, vars);
  return { lang, setLang, t };
}
