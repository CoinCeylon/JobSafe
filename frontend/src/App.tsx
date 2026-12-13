import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router";
import { AppHeader } from "./components/AppHeader";
import { TxToast } from "./components/TxToast";
import { Loading } from "./components/ui";
import { ApiError } from "./lib/api";
import { LangProvider, useLang } from "./lib/i18n";
import { useOwnPage } from "./lib/session";
import { WalletProvider } from "./lib/wallet";
import Home from "./pages/Home";
import Verify from "./pages/Verify";

// Job seekers load only the two pages above; the rest comes when needed.
const Worker = lazy(() => import("./pages/Worker"));
const Agency = lazy(() => import("./pages/Agency"));
const Poster = lazy(() => import("./pages/Poster"));
const Slbfe = lazy(() => import("./pages/Slbfe"));
const SignIn = lazy(() => import("./pages/SignIn"));
const PublicRecord = lazy(() => import("./pages/PublicRecord"));
const Privacy = lazy(() => import("./pages/Privacy"));

const queries: QueryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status > 0 && e.status < 500) } },
  queryCache: new QueryCache({
    // The sign-in ended while the page was open: ask the server again, which shows the sign-in page.
    onError: (e, q) => {
      if (e instanceof ApiError && e.status === 401 && q.queryKey[0] !== "session") void queries.invalidateQueries({ queryKey: ["session"] });
    },
  }),
});

function Layout() {
  const { t } = useLang();
  const { pathname } = useLocation();
  const foot = [useOwnPage() ?? (["/sign-in", "nav.sign_in"] as const), ["/record", "nav.record"] as const, ["/privacy", "nav.privacy"] as const];
  useEffect(() => void scrollTo(0, 0), [pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<Loading text="…" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/verify/:jobId" element={<Verify key={pathname} />} />
            <Route path="/worker" element={<Worker />} />
            <Route path="/agency" element={<Agency />} />
            <Route path="/agency/poster/:jobId" element={<Poster />} />
            <Route path="/slbfe" element={<Slbfe />} />
            <Route path="/sign-in" element={<SignIn />} />
            <Route path="/record" element={<PublicRecord />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
      </main>
      <TxToast />
      <footer className="no-print border-t border-line bg-white">
        <div className="wrap flex flex-wrap items-center gap-x-7 py-5 text-sm text-muted">
          <a href="tel:1989" className="act text-ink">
            <Phone aria-hidden size={16} className="text-pine" />
            {t("footer.hotline")}
          </a>
          {foot.map(([to, key]) => (
            <Link key={to} to={to} className="flex min-h-11 items-center font-medium hover:text-ink hover:underline">
              {t(key)}
            </Link>
          ))}
          <p className="w-full pt-1">{t("footer.demo")}</p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queries}>
      <LangProvider>
        <WalletProvider>
          <BrowserRouter>
            <Layout />
          </BrowserRouter>
        </WalletProvider>
      </LangProvider>
    </QueryClientProvider>
  );
}
