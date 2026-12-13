import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Building2, CircleCheck, ExternalLink, EyeOff, Hash, Lock, MessagesSquare, OctagonX, PlaneTakeoff, Search, Send, Stamp, Undo2, User, X, type LucideIcon } from "lucide-react";
import { useState, type CSSProperties, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Rosette, StatusPill } from "../components/ui";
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
    <form onSubmit={submit} className="max-w-[35rem]">
      <label htmlFor="job" className="mb-2 block text-[15px] font-semibold">
        {t("home.label")}
      </label>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <input
          id="job"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("home.placeholder")}
          autoComplete="off"
          autoCapitalize="characters"
          className="field min-h-13 border-0 text-[17px] sm:flex-1"
        />
        <button className="btn btn-ochre min-h-13 text-[17px] !font-bold">
          <Search aria-hidden size={19} strokeWidth={2.2} />
          {t("home.check")}
        </button>
      </div>
      <p className="mt-3 text-[15px] text-mist">{t("home.where")}</p>
    </form>
  );
}

export default function Home() {
  const { t } = useLang();
  const { data: config } = useQuery({ queryKey: ["config"], queryFn: () => get<Config>("/config") });
  return (
    <>
      <section className="relative overflow-hidden bg-pine pt-7 pb-10 text-white sm:pt-14 sm:pb-18">
        <Rosette size={680} className="-bottom-72 -left-52 text-[#7fb39b]/20" />
        <div className="wrap relative grid items-center gap-x-14 gap-y-10 lg:grid-cols-[1fr_28rem]">
          <div className="min-w-0">
            <h1 className="animate-up text-[2.3rem] leading-[1.02] font-extrabold tracking-[-0.028em] sm:text-6xl">{t("home.title")}</h1>
            <p className="mt-4 mb-7 max-w-[33rem] animate-up text-[17px] text-mist [animation-delay:90ms] sm:text-xl">{t("home.sub")}</p>
            <div className="animate-up [animation-delay:180ms]">
              <CheckForm />
            </div>
          </div>
          <SampleAds />
        </div>
      </section>

      {config?.telegram_bot && (
        <section className="bg-ochre-soft py-6">
          <div className="wrap flex flex-wrap items-center gap-x-7 gap-y-4">
            <MessagesSquare aria-hidden size={34} strokeWidth={1.6} className="text-ochre-ink" />
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="text-xl font-bold">{t("home.bot_title")}</h2>
              <p className="text-ochre-ink">{t("home.bot")}</p>
            </div>
            <a className="btn btn-primary max-sm:w-full" href={`https://t.me/${config.telegram_bot}`} target="_blank" rel="noreferrer">
              <Send aria-hidden size={18} />
              {t("home.bot_button")}
            </a>
          </div>
        </section>
      )}

      <MoneySteps />
      <ReportSection />
      <Facts />
    </>
  );
}

const ADS = {
  a: { verdict: "HIGH_RISK", name: "Lucky Star Travels", Icon: User, Stamp: OctagonX, Reason: X, m: "#f6c3c3", ink: "text-danger border-danger", foot: "bg-danger-soft" },
  b: { verdict: "VERIFIED", name: "Blue Lotus Overseas Employment", Icon: Building2, Stamp: BadgeCheck, Reason: CircleCheck, m: "#bfe3cd", ink: "text-leaf border-leaf", foot: "bg-leaf-soft" },
} as const;

/** Two sample ads, read the way JobSafe reads them. Made up, and nothing is sent anywhere. */
function SampleAds() {
  const { t } = useLang();
  const [which, setWhich] = useState<"a" | "b">("a");
  const ad = ADS[which];
  let n = 0;
  return (
    <div className="min-w-0">
      <p id="try" className="mb-2 font-semibold">
        {t("home.ad.try")}
      </p>
      <div role="group" aria-labelledby="try" className="mb-3 flex gap-1 rounded-[9px] bg-pine-dark/70 p-1">
        {(["a", "b"] as const).map((x) => (
          <button
            key={x}
            aria-pressed={which === x}
            onClick={() => setWhich(x)}
            className={`min-h-11 flex-1 cursor-pointer rounded-md px-2 text-[15px] leading-tight font-semibold transition-colors ${which === x ? "bg-white text-pine" : "text-mist hover:bg-white/10"}`}
          >
            {t(`home.ad.${x}`)}
          </button>
        ))}
      </div>
      {/* The key restarts the animation when the other ad is chosen. */}
      <div key={which} aria-live="polite" className="overflow-hidden rounded-xl text-ink shadow-[0_26px_64px_rgb(4_20_14/0.42)]">
        <div className="relative min-h-58 overflow-hidden bg-white px-5 pt-4.5 pb-25">
          <div aria-hidden className="beam absolute inset-x-0 h-[3px] bg-ochre shadow-[0_0_22px_7px_rgb(217_154_43/0.45)]" />
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e6ebe8] text-pine">
              <ad.Icon aria-hidden size={20} />
            </span>
            <div>
              <p className="leading-tight font-bold">{ad.name}</p>
              <p className="text-[13px] text-muted">{t(`home.ad.${which}.sub`)}</p>
            </div>
          </div>
          <p className="leading-[1.65]">
            {t(`home.ad.${which}.text`)
              .split(/\[\[|\]\]/)
              .map((part, i) =>
                i % 2 ? (
                  <mark key={i} className="mark text-inherit" style={{ "--m": ad.m, "--d": `${900 + 220 * n++}ms` } as CSSProperties}>
                    {part}
                  </mark>
                ) : (
                  part
                ),
              )}
          </p>
          <p className={`absolute right-4 bottom-6 -rotate-[9deg]`}>
            <span className={`stamp flex items-center gap-2.5 rounded-lg border-3 bg-white/95 px-4 py-2 text-[1.35rem] leading-tight font-extrabold ${ad.ink}`}>
              <ad.Stamp aria-hidden size={27} strokeWidth={2.2} className="shrink-0" />
              {t(`home.ad.${which}.stamp`)}
            </span>
          </p>
        </div>
        <ul className={`min-h-32 px-5 py-3.5 text-[15px] font-semibold ${ad.foot}`}>
          {([1, 2, 3] as const).map((i) => (
            <li key={i} className="flex animate-up items-center gap-2.5 py-1" style={{ animationDelay: `${2000 + i * 130}ms` }}>
              <ad.Reason aria-hidden size={18} strokeWidth={2.4} className={`shrink-0 ${which === "a" ? "text-danger" : "text-leaf"}`} />
              {t(`home.ad.${which}.${i}`)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const FEE = 100_000;
const rupees = (n: number) => `Rs.\u00a0${n.toLocaleString("en-US")}`;
// What the agency has after each step. The rest is still locked.
const STEPS: [1 | 2 | 3, LucideIcon, number][] = [
  [1, Lock, 0],
  [2, Stamp, 30_000],
  [3, PlaneTakeoff, FEE],
];

/** One example, three pictures side by side. Nothing to press, so nobody can miss a step. */
function MoneySteps() {
  const { t } = useLang();
  return (
    <section className="py-10 sm:py-18">
      <div className="wrap">
        <h2 className="text-[1.7rem] leading-[1.1] font-bold tracking-tight sm:text-[2.4rem]">{t("home.fee.title")}</h2>
        <p className="mt-2.5 text-[17px] text-muted">{t("home.fee.sub", { fee: rupees(FEE) })}</p>
        <ol className="mt-7 grid gap-4 lg:grid-cols-3">
          {STEPS.map(([n, Icon, agency]) => (
            <li key={n} className="card flex flex-col">
              <h3 className="flex items-center gap-3 text-xl leading-snug font-bold">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-pine text-white">
                  <Icon aria-hidden size={20} />
                </span>
                {n}. {t(`home.fee.step${n}`)}
              </h3>
              <p className="mt-3 mb-5 text-muted">{t(`home.fee.say${n}`)}</p>
              <div aria-hidden className="mt-auto flex h-7 gap-[3px] overflow-hidden rounded-md">
                {agency > 0 && <span className="bar-in bar-seen bg-ochre" style={{ width: `${(agency / FEE) * 100}%` }} />}
                {agency < FEE && <span className="flex-1 bg-pine" />}
              </div>
              <dl className="mt-3 space-y-1 text-[15px]">
                {(
                  [
                    ["home.fee.locked", FEE - agency, "bg-pine"],
                    ["home.fee.agency", agency, "bg-ochre"],
                  ] as const
                ).map(([key, amount, colour]) => (
                  <div key={key} className={`flex items-center justify-between gap-3 ${amount ? "" : "text-muted"}`}>
                    <dt className="flex items-center gap-2">
                      <span aria-hidden className={`size-3 shrink-0 rounded-[3px] ${colour} ${amount ? "" : "opacity-30"}`} />
                      {t(key)}
                    </dt>
                    <dd className="font-bold whitespace-nowrap tabular-nums">{rupees(amount)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex items-start gap-4 rounded-[10px] bg-leaf-soft p-5 sm:items-center sm:p-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-leaf text-white">
            <Undo2 aria-hidden size={20} />
          </span>
          <div>
            <h3 className="text-xl leading-snug font-bold">{t("home.fee.back")}</h3>
            <p className="mt-1 text-muted">{t("home.fee.back_text")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ReportSection() {
  const { t } = useLang();
  const points: [Key, LucideIcon][] = [
    ["home.report.p1", EyeOff],
    ["home.report.p2", BadgeCheck],
    ["home.report.p3", Hash],
  ];
  const line = (label: Key, value: string, hidden = false) => (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted">{t(label)}</dt>
      <dd className="text-right font-semibold">{hidden ? <span aria-label={t("home.report.hidden")} className="redact px-0.5">{value}</span> : value}</dd>
    </div>
  );
  return (
    <section className="relative overflow-hidden bg-pine py-10 text-white sm:py-18">
      <Rosette size={640} className="-top-60 -right-56 text-[#7fb39b]/17" />
      <div className="wrap relative grid items-center gap-x-16 gap-y-8 lg:grid-cols-[1fr_27rem]">
        <div className="min-w-0">
          <h2 className="text-[1.7rem] leading-[1.1] font-bold tracking-tight sm:text-[2.4rem]">{t("home.report.title")}</h2>
          <ul className="mt-4 text-[17px] text-[#e6eeea]">
            {points.map(([key, Icon]) => (
              <li key={key} className="flex gap-3 py-2">
                <Icon aria-hidden size={21} className="mt-0.5 shrink-0 text-ochre" />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 rounded-[10px] bg-white p-6 text-ink shadow-[0_20px_50px_rgb(4_20_14/0.35)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-pine pb-3">
            <h3 className="text-lg font-bold">{t("home.report.sample")}</h3>
            <StatusPill status="Approved" text={t("home.report.paid")} />
          </div>
          <dl className="pt-2.5">
            {line("home.report.name", "Nimal Perera", true)}
            {line("home.report.wallet", "addr_test1qq", true)}
            {line("label.agency", "Golden Gate")}
            {line("home.report.problem", t("report.category.overcharging"))}
          </dl>
        </div>
      </div>
    </section>
  );
}

const YEARS = [
  [2023, 1904, "bg-[#c5d2ca]"],
  [2024, 3356, "bg-[#7fa08f]"],
  [2025, 3459, "bg-pine text-white"],
] as const;

function Facts() {
  const { t } = useLang();
  const source = (name: string, href: string) => (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted underline underline-offset-4 hover:text-ink">
      {name}
      <ExternalLink aria-hidden size={14} />
    </a>
  );
  return (
    <section className="bg-white py-10 sm:py-18">
      <div className="wrap grid gap-x-18 gap-y-9 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <h2 className="text-[1.6rem] leading-[1.15] font-bold tracking-tight sm:text-[2rem]">{t("home.facts.title")}</h2>
          <p className="mt-1.5 mb-5 text-muted">{t("home.facts.sub")}</p>
          <dl className="space-y-2.5">
            {YEARS.map(([year, n, look]) => (
              <div key={year} className="flex items-center gap-3.5 tabular-nums">
                <dt className="w-11 font-semibold">{year}</dt>
                <dd className="min-w-0 flex-1">
                  <span className={`bar-in bar-seen flex h-10 min-w-19 items-center justify-end rounded pr-3 font-bold ${look}`} style={{ width: `${(n / 3459) * 100}%` }}>
                    {n.toLocaleString("en-US")}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          {source("The Morning, SLBFE", "https://www.themorning.lk/articles/O34VFBefOjQa07GHdxFZ")}
        </div>
        <div className="min-w-0 space-y-5 self-center">
          <div>
            <p className="text-xl leading-snug font-semibold">{t("home.facts.ads")}</p>
            {source("Hiru News", "https://hirunews.lk/en/428087/increase-in-foreign-job-scams-via-social-media")}
          </div>
          <div>
            <p className="text-xl leading-snug font-semibold">{t("home.facts.scam")}</p>
            {source("Ada Derana", "https://www.adaderana.lk/news.php?nid=113373")}
          </div>
        </div>
      </div>
    </section>
  );
}
