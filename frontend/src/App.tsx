import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router";
import { AppHeader } from "./components/AppHeader";
import { TxToast } from "./components/TxToast";
import { Loading } from "./components/ui";
import { LangProvider, useLang } from "./lib/i18n";
import { WalletProvider } from "./lib/wallet";
import Home from "./pages/Home";
import Verify from "./pages/Verify";

// Job seekers load only the two pages above; the rest comes when needed.
const Worker = lazy(() => import("./pages/Worker"));
const Agency = lazy(() => import("./pages/Agency"));
const Poster = lazy(() => import("./pages/Poster"));
const Slbfe = lazy(() => import("./pages/Slbfe"));

const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

function Layout() {
  const { t } = useLang();
  const { pathname } = useLocation();
  useEffect(() => void scrollTo(0, 0), [pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<Loading text="…" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/verify/:jobId" element={<Verify />} />
            <Route path="/worker" element={<Worker />} />
            <Route path="/agency" element={<Agency />} />
            <Route path="/agency/poster/:jobId" element={<Poster />} />
            <Route path="/slbfe" element={<Slbfe />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
      </main>
      <TxToast />
      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-5 text-sm text-slate-600">
          <a href="tel:1989" className="link py-2">
            {t("footer.hotline")}
          </a>
          <Link to="/worker" className="py-2 hover:underline">{t("nav.my_payments")}</Link>
          <Link to="/agency" className="py-2 hover:underline">{t("nav.agency")}</Link>
          <Link to="/slbfe" className="py-2 hover:underline">{t("nav.slbfe")}</Link>
          <p className="w-full text-muted">{t("footer.demo")}</p>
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
