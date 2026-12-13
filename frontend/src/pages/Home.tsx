import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { get, type Config } from "../lib/api";
import { useLang, type Key } from "../lib/i18n";

/** Accepts the number itself or a pasted verify link. */
export const jobIdFrom = (input: string) => (input.trim().match(/\/verify\/([^/?#\s]+)/)?.[1] ?? input).trim().toUpperCase();

export function CheckForm() {
  const { t } = useLang();
  const go = useNavigate();
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = jobIdFrom(value);
    if (id) go(`/verify/${encodeURIComponent(id)}`);
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="job" className="font-semibold">
        {t("home.label")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="job" required value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("home.placeholder")} autoComplete="off" autoCapitalize="characters" className="field text-lg sm:flex-1" />
        <button className="btn btn-primary text-lg">{t("home.check")}</button>
      </div>
    </form>
  );
}

const FACTS: [1 | 2 | 3, string][] = [
  [1, "https://www.themorning.lk/articles/O34VFBefOjQa07GHdxFZ"],
  [2, "https://www.adaderana.lk/news.php?nid=113373"],
  [3, "https://hirunews.lk/en/428087/increase-in-foreign-job-scams-via-social-media"],
];

export default function Home() {
  const { t } = useLang();
  const { data: config } = useQuery({ queryKey: ["config"], queryFn: () => get<Config>("/config") });
  return (
    <>
      <section className="bg-brand pb-24 text-white">
        <div className="mx-auto max-w-3xl px-4 pt-8 sm:pt-14">
          <h1 className="text-4xl leading-tight font-extrabold text-balance sm:text-5xl">{t("home.title")}</h1>
          <p className="mt-4 max-w-2xl text-lg text-indigo-100">{t("home.sub")}</p>
        </div>
      </section>
      <div className="mx-auto -mt-16 max-w-3xl space-y-10 px-4 pb-12">
        <div className="card space-y-3 shadow-lg">
          <CheckForm />
          <p className="text-sm text-muted">{t("home.where")}</p>
          {config?.telegram_bot && (
            <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p>{t("home.bot")}</p>
              <a className="btn btn-quiet shrink-0" href={`https://t.me/${config.telegram_bot}`} target="_blank" rel="noreferrer">
                {t("home.bot_button")}
              </a>
            </div>
          )}
        </div>

        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
          {([1, 2, 3] as const).map((n) => (
            <li key={n}>
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <span aria-hidden className="grid size-8 place-items-center rounded-full bg-brand text-base text-white">
                  {n}
                </span>
                {t(`home.step${n}.title`)}
              </h2>
              <p className="mt-2 text-slate-700">{t(`home.step${n}.text`)}</p>
            </li>
          ))}
        </ol>

        <section>
          <h2 className="text-2xl font-bold">{t("home.facts")}</h2>
          <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {FACTS.map(([n, href]) => (
              <li key={n} className="grid gap-x-6 py-4 sm:grid-cols-[13rem_1fr]">
                <span className="text-2xl font-extrabold text-brand">{t(`home.fact${n}.number` as Key)}</span>
                <span className="self-center">
                  {t(`home.fact${n}.text` as Key)}{" "}
                  <a className="link text-sm" href={href} target="_blank" rel="noreferrer">
                    {t("home.source")} ↗
                  </a>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
