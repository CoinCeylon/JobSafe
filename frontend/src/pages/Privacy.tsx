import { Activity, EyeOff, Lock, MessagesSquare, Scale, Search, type LucideIcon } from "lucide-react";
import { PageHead } from "../components/ui";
import { useLang } from "../lib/i18n";

const PARTS: ["check" | "pay" | "report" | "bot" | "staff" | "law", LucideIcon][] = [
  ["check", Search],
  ["pay", Lock],
  ["report", EyeOff],
  ["bot", MessagesSquare],
  ["staff", Activity],
  ["law", Scale],
];

export default function Privacy() {
  const { t } = useLang();
  return (
    <>
      <PageHead title={t("privacy.title")} sub={t("privacy.sub")} />
      <div className="wrap py-6 sm:py-9">
        <div className="max-w-4xl divide-y divide-line rounded-[10px] border border-line bg-white px-5 sm:px-7">
          {PARTS.map(([key, Icon]) => (
            <section key={key} className="flex gap-4 py-5 sm:gap-5 sm:py-6">
              <Icon aria-hidden size={26} strokeWidth={1.7} className="mt-0.5 shrink-0 text-pine" />
              <div className="min-w-0">
                <h2 className="text-xl leading-snug font-bold">{t(`privacy.${key}.title`)}</h2>
                <p className="mt-1.5 max-w-[65ch] text-muted">{t(`privacy.${key}.text`)}</p>
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
