import type { Lang } from "./i18n";

const LOCALE: Record<Lang, string> = { en: "en-GB", si: "si-LK", ta: "ta-LK" };

export const date = (ms: number, lang: Lang) =>
  new Date(Number(ms)).toLocaleDateString([LOCALE[lang], "en-GB"], { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });
export const dateTime = (ms: number, lang: Lang) =>
  new Date(Number(ms)).toLocaleString([LOCALE[lang], "en-GB"], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Colombo" });
export const money = (amount: number, currency: string) => `${currency} ${Number(amount).toLocaleString("en-US")}`;
export const ada = (lovelace: number) => (Number(lovelace) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const short = (s: string, head = 8, tail = 6) => (s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s);
